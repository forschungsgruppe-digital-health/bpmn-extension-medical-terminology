import { getDi, is } from 'bpmn-js/lib/util/ModelUtil.js';
import { TERMINOLOGY_ERROR_EVENT } from '../properties-panel/error-contract.js';
import { getAnnotations } from '../services/AnnotationHelper.js';
import { CommentChanges, getArtifactContainer, readDi } from './comment-changes.js';
import {
  getGeneratedCommentAssociationWaypoints,
  getGeneratedCommentParent,
  isFreePosition,
  placeGeneratedComment
} from './comment-placement.js';
import { CommentSpace, readGeometry, sameGeometry } from './diagram-layout.js';
import {
  GENERATED_COMMENT_TYPE,
  getGeneratedCommentDimensions,
  getGeneratedCommentLines,
  getGeneratedCommentText,
  isForeignGeneratedComment,
  isGeneratedComment
} from './generated-comment.js';

const UPDATE_COMMAND = 'terminologyComments.update';
const HIGH_PRIORITY = 5000;
const LOW_PRIORITY = 100;

/**
 * Global switch for BPMN TextAnnotations generated from terminology data.
 *
 * Every change is planned on a copy of the geometry, applied as a whole and put
 * on the command stack as one command. The switch state and the record of the
 * inserted space (`_state`) belong to that command, so undo and redo restore
 * them together with the comments.
 *
 * @param {import('diagram-js/lib/core/EventBus.js').default} eventBus
 * @param {import('diagram-js/lib/core/ElementRegistry.js').default} elementRegistry
 * @param {import('diagram-js/lib/core/GraphicsFactory.js').default} graphicsFactory
 * @param {import('didi').Injector} injector
 */
export default function TerminologyCommentVisibility(eventBus, elementRegistry, graphicsFactory, injector) {
  this._eventBus = eventBus;
  this._elementRegistry = elementRegistry;
  this._graphicsFactory = graphicsFactory;
  this._terminologyRegistry = injector.get('terminologyRegistry', false);
  this._commandStack = injector.get('commandStack', false);
  this._elementFactory = injector.get('elementFactory', false);
  this._bpmnFactory = injector.get('bpmnFactory', false);
  this._bpmnUpdater = injector.get('bpmnUpdater', false);
  this._moddle = injector.get('moddle');
  this._canvas = injector.get('canvas');
  this._textRenderer = injector.get('textRenderer');
  this._state = createState(false);
  this._announcedVisible = false;
  this._toggling = false;

  eventBus.on('import.done', () => {
    this._state = createState(this._getGeneratedComments().length > 0);
    this._refreshGeneratedComments();
    this._announce();
  });

  if (this._commandStack && this._canModel()) {
    this._commandStack.register(UPDATE_COMMAND, this._createCommandHandler());
    this._followCommands();
  }
}

TerminologyCommentVisibility.$inject = [
  'eventBus',
  'elementRegistry',
  'graphicsFactory',
  'injector'
];

/**
 * Whether the switch is on.
 *
 * @returns {boolean}
 */
TerminologyCommentVisibility.prototype.isVisible = function() {
  return this._state.visible;
};

/**
 * Generate BPMN TextAnnotations from the current terminology data, or remove
 * them and give back the space that was inserted for them.
 *
 * This is one undo step. If it fails, the diagram and the switch stay as they
 * were and the error is thrown.
 *
 * @param {boolean} visible
 */
TerminologyCommentVisibility.prototype.setVisible = function(visible) {
  const next = Boolean(visible);
  if (next === this.isVisible() && (next || !this._getGeneratedComments().length)) {
    return;
  }
  this._assertModelingServices();

  this._toggling = true;
  try {
    this._update(update => {
      update.removeComments(this._getGeneratedComments());
      if (next) {
        this._getAnnotatedTargets().forEach(target => update.createComment(target));
      } else {
        update.restoreLayout();
      }
    }, next);
  } finally {
    this._toggling = false;
    this._announce();
  }
};

TerminologyCommentVisibility.prototype._announce = function() {
  this._announcedVisible = this.isVisible();
  this._eventBus.fire('terminology.comments.changed', { visible: this._announcedVisible });
};

TerminologyCommentVisibility.prototype._createCommandHandler = function() {
  let labelsToRestore = [];

  // After diagram-js redrew the changed elements, before `commandStack.changed`.
  this._eventBus.on('elements.changed', LOW_PRIORITY, () => {
    labelsToRestore.forEach(changes => changes.restoreLabelDi());
    labelsToRestore = [];
  });

  const finish = (context, state) => {
    this._state = state;
    labelsToRestore.push(context.changes);
    return [ ...context.changes.getElements(), ...context.targets ];
  };

  return {
    execute: context => {
      if (context.isApplied) {
        context.isApplied = false;
      } else {
        context.changes.apply();
      }
      return finish(context, context.nextState);
    },
    revert: context => {
      context.changes.revert();
      return finish(context, context.previousState);
    }
  };
};

/**
 * Plan and apply a change of the generated comments as one command.
 *
 * @param {(update: CommentUpdate) => void} plan
 * @param {boolean} visible
 */
TerminologyCommentVisibility.prototype._update = function(plan, visible) {
  const update = new CommentUpdate(this);
  const context = { previousState: this._state };

  try {
    plan(update);
    context.changes = update.createChanges();
    context.changes.apply();
  } catch (error) {
    update.discard();
    throw error;
  }

  context.isApplied = true;
  context.targets = update.targets;
  context.nextState = createState(visible, update.getSpaceRecords());
  try {
    this._commandStack.execute(UPDATE_COMMAND, context);
  } catch (error) {
    // A listener of another module failed before the command took effect.
    if (context.isApplied) {
      context.changes.revert();
      update.discard();
    }
    throw error;
  }
};

/**
 * Keep comments in sync with terminology data. The refresh runs inside the
 * command that changed the data, so both are undone together.
 */
TerminologyCommentVisibility.prototype._followCommands = function() {
  let depth = 0;
  let isCommandRunning = false;
  let before;

  this._eventBus.on('commandStack.preExecute', HIGH_PRIORITY, () => {
    isCommandRunning = true;
    if (depth++ === 0) {
      before = this.isVisible() && !this._toggling ? this._describeTargets() : undefined;
    }
  });

  this._eventBus.on('commandStack.postExecuted', LOW_PRIORITY, () => {
    if (depth === 1 && before) {
      this._refreshChangedSince(before);
    }
    depth--;
  });

  this._eventBus.on([ 'commandStack.execute', 'commandStack.revert' ], HIGH_PRIORITY, () => {
    isCommandRunning = true;
  });

  this._eventBus.on('commandStack.changed', HIGH_PRIORITY, () => {
    depth = 0;
    isCommandRunning = false;
    if (!this._toggling && this.isVisible() !== this._announcedVisible) {
      this._announce();
    }
  });

  // Data changed without a command, for example through `addAnnotation()`.
  this._eventBus.on('element.changed', ({ element }) => {
    if (isCommandRunning || !this.isVisible() || !this._isCommentTarget(element)) {
      return;
    }
    if (this._isOutdated(element)) {
      this._refreshComments([ element ], []);
    }
  });
};

TerminologyCommentVisibility.prototype._describeTargets = function() {
  const signatures = new Map();
  const comments = new Set();

  for (const element of this._elementRegistry.getAll()) {
    if (!this._isCommentTarget(element)) {
      continue;
    }
    const annotations = getAnnotations(element.businessObject);
    const linked = getLinkedComments(element);
    if (annotations.length || linked.length) {
      linked.forEach(comment => comments.add(comment));
      signatures.set(element, {
        lines: JSON.stringify(getGeneratedCommentLines(annotations, this._terminologyRegistry)),
        comments: linked.map(comment => comment.id).join()
      });
    }
  }
  return { signatures, comments };
};

TerminologyCommentVisibility.prototype._refreshChangedSince = function(before) {
  const after = this._describeTargets();
  const targets = [ ...after.signatures ].filter(([ target, { lines, comments } ]) => {
    const previous = before.signatures.get(target);
    if (previous && previous.lines !== lines) {
      return true;
    }
    return previous?.comments !== comments && this._isOutdated(target);
  }).map(([ target ]) => target);
  // The target or the association of these comments was deleted.
  const orphans = [ ...before.comments ].filter(comment =>
    !after.comments.has(comment) && this._elementRegistry.get(comment.id) === comment
  );
  if (targets.length || orphans.length) {
    this._refreshComments(targets, orphans);
  }
};

/** Never throws: an outdated comment must not break the user's own change. */
TerminologyCommentVisibility.prototype._refreshComments = function(targets, orphans) {
  try {
    this._update(update => {
      const outdated = targets.map(target => ({ target, comments: getLinkedComments(target) }));
      const removed = [ ...orphans, ...outdated.flatMap(({ comments }) => comments) ];
      const bounds = new Map(removed.map(comment => [ comment, readGeometry(comment) ]));
      update.removeComments(removed);
      orphans.forEach(comment => update.reclaimSpace(comment, bounds.get(comment)));

      for (const { target, comments } of outdated) {
        const isAnnotated = getAnnotations(target.businessObject).length > 0;
        const previous = comments.length === 1 ? bounds.get(comments[0]) : undefined;
        if (isAnnotated && previous && update.createCommentAt(target, previous)) {
          continue;
        }
        comments.forEach(comment => update.reclaimSpace(comment, bounds.get(comment)));
        if (isAnnotated) {
          update.createComment(target);
        }
      }
    }, this.isVisible());
  } catch (error) {
    console.error('Failed to refresh generated terminology comments.', error);
    this._eventBus.fire(TERMINOLOGY_ERROR_EVENT, {
      element: targets[0],
      error,
      operation: 'refreshComments'
    });
  }
};

TerminologyCommentVisibility.prototype._isOutdated = function(target) {
  const annotations = getAnnotations(target.businessObject);
  const comments = getLinkedComments(target);
  if (!annotations.length || comments.length !== 1) {
    return annotations.length > 0 || comments.length > 0;
  }

  const { text } = comments[0].businessObject;
  const lines = getGeneratedCommentLines(annotations, this._terminologyRegistry);
  return withoutWhitespace(text) !== withoutWhitespace(lines.join(''))
    && text !== this._renderText(annotations);
};

TerminologyCommentVisibility.prototype._renderText = function(annotations) {
  return getGeneratedCommentText(annotations, this._terminologyRegistry, this._textRenderer);
};

TerminologyCommentVisibility.prototype._getGeneratedComments = function() {
  return this._elementRegistry.getAll().filter(element =>
    isGeneratedComment(element.businessObject)
  );
};

TerminologyCommentVisibility.prototype._getAnnotatedTargets = function() {
  return this._elementRegistry.getAll().filter(element =>
    this._isCommentTarget(element) && getAnnotations(element.businessObject).length
  );
};

TerminologyCommentVisibility.prototype._isCommentTarget = function(element) {
  if (
    !element
    || element.labelTarget
    || element.businessObject?.$type === 'bpmn:TextAnnotation'
    || isGeneratedComment(element.businessObject)
  ) {
    return false;
  }

  if (Array.isArray(element.waypoints)) {
    return element.waypoints.length >= 2
      && element.waypoints.every(point => Number.isFinite(point?.x) && Number.isFinite(point?.y))
      && element.businessObject?.$type !== 'bpmn:Association';
  }

  return Number.isFinite(element.x)
    && Number.isFinite(element.y)
    && element.width > 0
    && element.height > 0;
};

TerminologyCommentVisibility.prototype._canModel = function() {
  return Boolean(this._elementFactory && this._bpmnFactory && this._bpmnUpdater);
};

TerminologyCommentVisibility.prototype._assertModelingServices = function() {
  if (!this._commandStack || !this._canModel()) {
    throw new Error('Terminology comment toggling requires a bpmn-js modeler.');
  }
};

TerminologyCommentVisibility.prototype._refreshGeneratedComments = function() {
  this._getGeneratedComments().forEach(comment => {
    const gfx = this._elementRegistry.getGraphics(comment);
    if (gfx) {
      this._graphicsFactory.update('shape', comment, gfx);
    }
  });
};

/**
 * Plans one change of the generated comments without touching the diagram.
 */
class CommentUpdate {
  constructor(service) {
    this._service = service;
    this._spaces = new Map();
    this._originals = new Map();
    this._removals = [];
    this._additions = [];
    this.targets = [];
  }

  removeComments(comments) {
    const connections = new Set();
    const collect = element => {
      for (const connection of [ ...element.incoming, ...element.outgoing ]) {
        if (!connections.has(connection)) {
          connections.add(connection);
          collect(connection);
        }
      }
    };
    comments.forEach(collect);

    for (const element of [ ...connections, ...comments ]) {
      this._getSpace(element).geometry.delete(element);
      this._removals.push(element);
    }
    for (const connection of connections) {
      this.targets.push(...[ connection.source, connection.target ].filter(end =>
        !comments.includes(end) && !connections.has(end)));
    }
  }

  /** Create the comment at the free position closest to its target. */
  createComment(target) {
    const { text, size } = this._getContent(target);
    this._addComment(target, text, placeGeneratedComment(target, size, this._getSpace(target)));
  }

  /** Keep the position of the previous comment if the new one fits there. */
  createCommentAt(target, previous) {
    const { text, size } = this._getContent(target);
    const bounds = {
      x: previous.x,
      y: Math.round(previous.y + (previous.height - size.height) / 2),
      ...size
    };
    if (!isFreePosition(target, bounds, this._getSpace(target).geometry)) {
      return false;
    }
    this._addComment(target, text, bounds);
    return true;
  }

  reclaimSpace(comment, bounds) {
    this._getSpace(comment).reclaim(bounds, comment);
  }

  restoreLayout() {
    const { _canvas: canvas, _state: state } = this._service;
    for (const root of state.spaces.keys()) {
      if (canvas.getRootElements().includes(root)) {
        this._getSpaceOfRoot(root).restore();
      }
    }
  }

  createChanges() {
    const geometry = [];
    for (const [ root, space ] of this._spaces) {
      const originals = this._originals.get(root);
      for (const [ element, next ] of space.geometry) {
        if (this._isPlanned(element)) {
          Object.assign(element, next);
        } else if (!sameGeometry(readGeometry(element), next)) {
          const original = originals.get(element);
          geometry.push({
            element,
            geometry: next,
            originalDi: sameGeometry(original?.geometry, next) ? original.di : undefined
          });
        }
      }
    }

    const { _bpmnUpdater: bpmnUpdater, _canvas, _elementRegistry, _moddle } = this._service;
    for (const { element } of this._additions) {
      if (element.waypoints) {
        bpmnUpdater.updateConnectionWaypoints(element);
      } else {
        bpmnUpdater.updateBounds(element);
      }
    }
    return new CommentChanges(
      { bpmnUpdater, canvas: _canvas, elementRegistry: _elementRegistry, moddle: _moddle },
      { removals: this._removals, geometry, additions: this._additions }
    );
  }

  /** The inserted space per plane, with the BPMN-DI from before the insertion. */
  getSpaceRecords() {
    const records = new Map(this._service._state.spaces);
    for (const [ root, { record } ] of this._spaces) {
      if (record) {
        records.set(root, { ...record, originals: this._originals.get(root) });
      } else {
        records.delete(root);
      }
    }
    return records;
  }

  /** Release the ids of elements that were planned but not added. */
  discard() {
    this._additions.forEach(({ element }) => this._service._moddle.ids.unclaim(element.id));
  }

  _isPlanned(element) {
    return this._additions.some(addition => addition.element === element);
  }

  _getContent(target) {
    const { _textRenderer: textRenderer } = this._service;
    const text = this._service._renderText(getAnnotations(target.businessObject));
    return { text, size: getGeneratedCommentDimensions(text, textRenderer) };
  }

  _addComment(target, text, bounds) {
    const { _bpmnFactory, _canvas, _elementFactory, _moddle } = this._service;
    const businessObject = _bpmnFactory.create('bpmn:TextAnnotation', {
      text,
      textFormat: 'text/plain'
    });
    const generatedMarker = _moddle.create(GENERATED_COMMENT_TYPE);
    const extensionElements = _moddle.create('bpmn:ExtensionElements', {
      values: [ generatedMarker ]
    });
    generatedMarker.$parent = extensionElements;
    extensionElements.$parent = businessObject;
    businessObject.extensionElements = extensionElements;
    const comment = _elementFactory.createShape({
      type: 'bpmn:TextAnnotation',
      businessObject,
      ...bounds
    });

    const parent = getGeneratedCommentParent(target);
    const position = {
      parent,
      semanticParent: getArtifactContainer(parent),
      plane: getDi(_canvas.findRoot(target))
    };
    this._additions.push({ element: comment, ...position });

    const { geometry } = this._getSpace(target);
    const waypoints = getGeneratedCommentAssociationWaypoints(target, geometry.get(target), bounds);
    const association = _elementFactory.createConnection({
      type: 'bpmn:Association',
      businessObject: _bpmnFactory.create('bpmn:Association', {
        sourceRef: target.businessObject,
        targetRef: businessObject
      }),
      waypoints
    });
    this._additions.push({ element: association, ...position, source: target, target: comment });
    this.targets.push(target);

    geometry.set(comment, bounds);
    geometry.set(association, { waypoints });
  }

  _getSpace(element) {
    return this._getSpaceOfRoot(this._service._canvas.findRoot(element));
  }

  _getSpaceOfRoot(root) {
    if (!this._spaces.has(root)) {
      const { _canvas: canvas, _elementRegistry: elementRegistry, _state: state } = this._service;
      const elements = elementRegistry.getAll().filter(element =>
        element !== root && canvas.findRoot(element) === root);
      const record = state.spaces.get(root);
      this._originals.set(root, record?.originals || new Map(elements.map(element =>
        [ element, { geometry: readGeometry(element), di: readDi(element) } ])));
      this._spaces.set(root, new CommentSpace(
        elements,
        record,
        element => isGeneratedComment(element.businessObject),
        element => isForeignGeneratedComment(element?.businessObject)
      ));
    }
    return this._spaces.get(root);
  }
}

function createState(visible, spaces = new Map()) {
  return { visible, spaces };
}

/** Generated comments of a target, without those it is only associated with. */
function getLinkedComments(target) {
  const comments = getAssociatedElements(target).filter(end =>
    isGeneratedComment(end.businessObject) && getCommentTarget(end) === target);
  return [ ...new Set(comments) ];
}

/** The user may associate further elements with the comment of an annotated one. */
function getCommentTarget(comment) {
  const ends = getAssociatedElements(comment);
  return ends.find(end => getAnnotations(end.businessObject).length) || ends[0];
}

function getAssociatedElements(element) {
  return [ ...(element.incoming || []), ...(element.outgoing || []) ]
    .filter(connection => is(connection, 'bpmn:Association'))
    .map(connection => connection.source === element ? connection.target : connection.source);
}

function withoutWhitespace(text = '') {
  return text.replace(/\s+/g, '');
}
