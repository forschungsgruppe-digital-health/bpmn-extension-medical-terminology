import { readFileSync } from 'node:fs';
import ts from 'typescript';

/**
 * Describe the runtime exports of an imported module, one line per export.
 * Classes list their public members, so that a removed method shows up as
 * well; members starting with `_` are internal by convention.
 */
export function describeRuntimeExports(moduleNamespace) {
  return Object.keys(moduleNamespace).sort().map(name => {
    const value = moduleNamespace[name];

    if (typeof value === 'function' && /^class\b/.test(Function.prototype.toString.call(value))) {
      return `class ${name} { ${describeClassMembers(value).join(', ')} }`;
    }

    return `${Array.isArray(value) ? 'array' : typeof value} ${name}`;
  });
}

function describeClassMembers(constructor) {
  return Object.entries(Object.getOwnPropertyDescriptors(constructor.prototype))
    .filter(([name]) => name !== 'constructor' && !name.startsWith('_'))
    .map(([name, descriptor]) => typeof descriptor.value === 'function' ? `${name}()` : name)
    .sort();
}

/**
 * Describe the exported declarations of a `.d.ts` file, one line per export.
 * Interfaces and classes list their members, `?` marks an optional one.
 */
export function describeDeclaredExports(filePath) {
  const source = ts.createSourceFile(
    filePath,
    readFileSync(filePath, 'utf8'),
    ts.ScriptTarget.Latest,
    true
  );
  const lines = [];

  for (const statement of source.statements) {
    if (ts.isExportAssignment(statement)) {
      lines.push(`default = ${statement.expression.getText(source)}`);
      continue;
    }

    // Re-exports would need the target file; fail loudly instead of missing them.
    if (ts.isExportDeclaration(statement)) {
      throw new Error(`Unsupported re-export in ${filePath}: ${statement.getText(source)}`);
    }

    const isExported = ts.canHaveModifiers(statement)
      && ts.getModifiers(statement)?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword);
    if (isExported) lines.push(...describeDeclaration(statement, source));
  }

  // Overloads repeat a line.
  return [...new Set(lines)].sort();
}

function describeDeclaration(statement, source) {
  if (ts.isInterfaceDeclaration(statement)) {
    return [`interface ${statement.name.text} { ${describeMembers(statement, source)} }`];
  }
  if (ts.isClassDeclaration(statement)) {
    return [`class ${statement.name.text} { ${describeMembers(statement, source)} }`];
  }
  if (ts.isTypeAliasDeclaration(statement)) return [`type ${statement.name.text}`];
  if (ts.isFunctionDeclaration(statement)) return [`function ${statement.name.text}`];
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.map(declaration => `const ${declaration.name.getText(source)}`);
  }

  throw new Error(`Unsupported exported declaration: ${statement.getText(source)}`);
}

function describeMembers(node, source) {
  return node.members
    .filter(member => member.name || ts.isIndexSignatureDeclaration(member))
    .map(member => {
      if (!member.name) return '[index signature]';
      const isMethod = ts.isMethodSignature(member) || ts.isMethodDeclaration(member);
      return `${member.name.getText(source)}${member.questionToken ? '?' : ''}${isMethod ? '()' : ''}`;
    })
    .sort()
    .join(', ');
}

/** Describe the types and properties of a moddle descriptor. */
export function describeModdleDescriptor(descriptor) {
  return [
    `namespace ${descriptor.prefix} = ${descriptor.uri}`,
    ...descriptor.types.map(type => {
      const properties = (type.properties || []).map(property =>
        `${property.isAttr ? '@' : ''}${property.name}: ${property.type}${property.isMany ? '[]' : ''}`
      );
      return `${descriptor.prefix}:${type.name} extends ${type.superClass.join(', ')} { ${properties.join(', ')} }`;
    })
  ];
}
