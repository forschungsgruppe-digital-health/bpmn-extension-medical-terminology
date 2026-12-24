import { getDi, is } from 'bpmn-js/lib/util/ModelUtil.js';
import { readGeometry, sameGeometry } from './diagram-layout.js';

/**
 * A reversible set of diagram changes: remove comments, change geometry, add
 * comments. All of it is applied or none of it.
 *
 * This deliberately does not run nested modeling commands. The diagram-js
 * command stack is not exception safe: an error inside a command leaves it in
 * its "executing" state for the rest of the session, and no public API resets
 * it. `apply()` therefore runs before the command is put on the stack.
 */
export class CommentChanges {
  /**
   * @param {{ canvas: any, elementRegistry: any, bpmnUpdater: any, moddle: any }} services
   * @param {{ removals: any[], geometry: any[], additions: any[] }} changes
   */
  constructor(services, { removals, geometry, additions }) {
    this._steps = [
      ...removals.map(element => new PresenceStep(services, element)),
      ...geometry.map(change => new GeometryStep(services, change)),
      ...additions.map(({ element, ...position }) => new PresenceStep(services, element, position))
    ];
  }

  apply() {
    const started = [];
    try {
      for (const step of this._steps) {
        started.push(step);
        step.apply();
      }
    } catch (error) {
      started.reverse().forEach(step => step.revert());
      throw error;
    }
  }

  revert() {
    [ ...this._steps ].reverse().forEach(step => step.revert());
  }

  getElements() {
    return this._steps.map(step => step.element);
  }

  /** See `GeometryStep#restoreLabelDi`. */
  restoreLabelDi() {
    this._steps.forEach(step => step.restoreLabelDi?.());
  }
}

/**
 * Adds an element at the given position, or removes it when there is none.
 * Both directions tolerate a half-finished counterpart.
 */
class PresenceStep {
  constructor({ canvas, elementRegistry, moddle }, element, position) {
    this.element = element;
    this._canvas = canvas;
    this._elementRegistry = elementRegistry;
    this._ids = moddle.ids;
    this._position = position;
    this._isAddition = Boolean(position);
  }

  apply() {
    if (this._isAddition) {
      this._add();
    } else {
      this._position = this._readPosition();
      this._remove();
    }
  }

  revert() {
    if (this._isAddition) {
      this._remove();
    } else if (this._position) {
      this._add();
    }
  }

  _readPosition() {
    const { element } = this;
    const { businessObject } = element;
    const di = getDi(element);
    return {
      parent: element.parent,
      parentIndex: element.parent.children.indexOf(element),
      source: element.source,
      target: element.target,
      semanticParent: businessObject.$parent,
      semanticIndex: businessObject.$parent.get('artifacts').indexOf(businessObject),
      plane: di.$parent,
      planeIndex: di.$parent.get('planeElement').indexOf(di)
    };
  }

  _add() {
    const { element, _position: position } = this;
    const { businessObject } = element;

    if (!this._ids.assigned(businessObject.id)) {
      this._ids.claim(businessObject.id, businessObject);
    }
    insert(position.semanticParent, 'artifacts', businessObject, position.semanticIndex);
    insert(position.plane, 'planeElement', getDi(element), position.planeIndex);

    if (this._elementRegistry.get(element.id)) {
      return;
    }
    if (element.waypoints) {
      element.source = position.source;
      element.target = position.target;
      this._canvas.addConnection(element, position.parent, position.parentIndex);
    } else {
      this._canvas.addShape(element, position.parent, position.parentIndex);
    }
  }

  _remove() {
    const { element } = this;
    const { businessObject } = element;

    if (this._elementRegistry.get(element.id)) {
      if (element.waypoints) {
        this._canvas.removeConnection(element);
      } else {
        this._canvas.removeShape(element);
      }
    }
    // Left over when adding the element failed before it was registered.
    if (element.parent) {
      element.parent.children.remove(element);
      element.parent = null;
    }
    if (element.waypoints) {
      element.source = null;
      element.target = null;
    }
    remove('artifacts', businessObject);
    remove('planeElement', getDi(element));
    this._ids.unclaim(businessObject.id);
  }
}

/**
 * Moves or resizes an element together with its BPMN-DI. `originalDi` restores
 * recorded values as they were, including decimals bpmn-js rounds on import.
 */
class GeometryStep {
  constructor({ bpmnUpdater }, { element, geometry, originalDi }) {
    this.element = element;
    this._bpmnUpdater = bpmnUpdater;
    this._from = { geometry: readGeometry(element), di: readDi(element) };
    this._to = { geometry, di: originalDi };
  }

  apply() {
    this._set(this._to);
  }

  revert() {
    this._set(this._from);
  }

  _set(state) {
    const { element } = this;
    this._current = state;
    Object.assign(element, state.geometry);
    if (!getDi(element)) {
      // A custom diagram element of the host without BPMN-DI: geometry only.
      return;
    }
    if (state.di) {
      writeDi(element, state.di);
    } else if (element.waypoints) {
      this._bpmnUpdater.updateConnectionWaypoints(element);
    } else {
      this._bpmnUpdater.updateBounds(element);
    }
  }

  /**
   * bpmn-js rewrites the DI of a label from its rounded bounds whenever the
   * label is redrawn. Put the recorded values back afterwards.
   */
  restoreLabelDi() {
    const { element, _current: state } = this;
    if (element.labelTarget && state?.di && sameGeometry(readGeometry(element), state.geometry)) {
      writeDi(element, state.di);
    }
  }
}

/**
 * BPMN-DI values of an element that follow its geometry; `undefined` for a
 * custom diagram element of the host that has no BPMN-DI.
 */
export function readDi(element) {
  const di = getDi(element);
  if (!di) {
    return undefined;
  }
  if (element.waypoints) {
    return { waypoint: di.get('waypoint') };
  }

  const label = di.get('label');
  const labelBounds = readBounds(label?.get('bounds'));
  if (element.labelTarget) {
    return { label, labelBounds };
  }
  // The bounds of an external label belong to the label element.
  return { bounds: readBounds(di.get('bounds')), labelBounds: element.label ? undefined : labelBounds };
}

function writeDi(element, state) {
  const di = getDi(element);
  if (element.waypoints) {
    di.set('waypoint', state.waypoint);
    return;
  }

  if (element.labelTarget) {
    di.set('label', state.label);
    if (state.label && !state.labelBounds) {
      state.label.set('bounds', undefined);
    }
  } else if (state.bounds) {
    Object.assign(di.get('bounds'), state.bounds);
  }
  if (state.labelBounds) {
    Object.assign(di.get('label').get('bounds'), state.labelBounds);
  }
}

function readBounds(bounds) {
  if (!bounds) {
    return undefined;
  }
  const { x, y, width, height } = bounds;
  return { x, y, width, height };
}

/** BPMN element that holds the artifacts drawn inside of a diagram element. */
export function getArtifactContainer(parent) {
  let container = parent.businessObject;
  while (container && !is(container, 'bpmn:Process')
    && !is(container, 'bpmn:SubProcess')
    && !is(container, 'bpmn:Collaboration')) {
    container = is(container, 'bpmn:Participant') ? container.processRef : container.$parent;
  }
  return container;
}

function insert(parent, property, item, index) {
  const collection = parent.get(property);
  if (!collection.includes(item)) {
    collection.splice(index ?? collection.length, 0, item);
  }
  item.$parent = parent;
}

function remove(property, item) {
  const collection = item.$parent?.get(property);
  const index = collection ? collection.indexOf(item) : -1;
  if (index >= 0) {
    collection.splice(index, 1);
  }
  item.$parent = null;
}
