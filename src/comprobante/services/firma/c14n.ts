/**
 * Canonicalización XML (C14N 1.0) usada por la firma XAdES moderna.
 */
import { XMLBuilder, XMLParser } from 'fast-xml-parser';

/** Nodo del árbol de fast-xml-parser con preserveOrder. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type NodoXml = Record<string, any>;

interface Atributo {
  name: string;
  namespacePrefix?: string;
  namespaceURI?: string;
  value: string;
}

export interface EspacioNombres {
  prefix?: string;
  uri: string;
}

const CommentNodeIdentifier = '#comment';

// El parser se usa con processEntities: false, así que el texto llega con las
// entidades sin decodificar (&lt;, &amp;...). Se decodifican antes de escapar según
// C14N; si no, '&lt;' se convertía en '&amp;lt;' y la firma quedaba inválida.
function decodeEntities(value: unknown): string {
  return String(value).replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, (entity, name) => {
    switch (name) {
      case 'lt': return '<';
      case 'gt': return '>';
      case 'amp': return '&';
      case 'quot': return '"';
      case 'apos': return "'";
      default:
        return String.fromCodePoint(
          name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10),
        );
    }
  });
}

function processAttributeValue(value: string): string {
  return decodeEntities(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/"/g, '&quot;')
    .replace(/\t/g, '&#x9;')
    .replace(/\n/g, '&#xA;')
    .replace(/\r/g, '&#xD;');
}

function processTagValue(value: string): string {
  return decodeEntities(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r/g, '&#xD;');
}

function parseXml(xml: string): NodoXml[] {
  const parserOptions = {
    commentPropName: '#comment',
    ignoreAttributes: false,
    ignoreDeclaration: true,
    parseTagValue: false,
    preserveOrder: true,
    trimValues: false,
    processEntities: false,
    ignorePiTags: true,
    attributeValueProcessor: (_name: string, value: string) => processAttributeValue(value),
    tagValueProcessor: (_name: string, value: string) => processTagValue(value)
  };
  const parser = new XMLParser(parserOptions);
  return parser.parse(xml);
}

function buildXml(data: NodoXml[]): string {
  const builderOptions = {
    ignoreAttributes: false,
    preserveOrder: true,
    processEntities: false,
    suppressEmptyNode: false
  };
  const builder = new XMLBuilder(builderOptions);
  return builder.build(data);
}

function attributeCompare(a: Atributo, b: Atributo): number {
  if (!a.namespaceURI && b.namespaceURI) return -1;
  if (!b.namespaceURI && a.namespaceURI) return 1;
  const left = (a.namespaceURI || '') + a.name;
  const right = (b.namespaceURI || '') + b.name;
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function namespaceCompare(a: EspacioNombres, b: EspacioNombres): number {
  if (!a.prefix) return -1;
  if (!b.prefix) return 1;
  if (a.prefix === b.prefix) return 0;
  return a.prefix < b.prefix ? -1 : 1;
}

function parseAttributesAndNamespaces(data: Record<string, string>): { attributes: Atributo[]; namespaces: EspacioNombres[] } {
  const attributes: Atributo[] = [];
  const attributesWithPendingNamespace: Atributo[] = [];
  const namespacesByPrefix: Record<string, EspacioNombres> = {};

  for (const rawKey of Object.keys(data)) {
    const key = rawKey.substring(2);
    const splittedKey = key.split(':');
    const isNamespace = splittedKey[0] === 'xmlns';
    const isAttribute = !isNamespace;
    const isAttributeWithNamespace = isAttribute && splittedKey.length === 2;

    if (isNamespace) {
      const prefix = splittedKey[1];
      namespacesByPrefix[prefix] = { prefix, uri: data[rawKey] };
    }

    if (isAttribute) {
      if (isAttributeWithNamespace) {
        const prefix = splittedKey[0];
        const namespaceURI = namespacesByPrefix[prefix]?.uri;
        if (namespaceURI === undefined) {
          attributesWithPendingNamespace.push({
            name: splittedKey[1],
            namespaceURI,
            namespacePrefix: prefix,
            value: data[rawKey]
          });
        } else {
          attributes.push({
            name: splittedKey[1],
            namespacePrefix: prefix,
            namespaceURI,
            value: data[rawKey]
          });
        }
      } else {
        attributes.push({
          name: splittedKey[0],
          namespacePrefix: undefined,
          namespaceURI: undefined,
          value: data[rawKey]
        });
      }
    }
  }

  const solvedAttributesWithPendingNamespace = attributesWithPendingNamespace.map((attr) => ({
    ...attr,
    namespaceURI: namespacesByPrefix[attr.namespacePrefix ?? '']?.uri,
    value: attr.value
  }));

  return {
    attributes: [...attributes, ...solvedAttributesWithPendingNamespace],
    namespaces: Object.values(namespacesByPrefix)
  };
}

function insertAttributesAndNamespaces(node: NodoXml, attributes: Atributo[], namespaces: EspacioNombres[]): void {
  const toInsert: Record<string, string> = {};
  namespaces.forEach((namespace) => {
    toInsert[`@_xmlns${namespace.prefix ? `:${namespace.prefix}` : ''}`] = namespace.uri;
  });
  attributes.forEach((attr) => {
    toInsert[`@_${attr.namespacePrefix ? `${attr.namespacePrefix}:${attr.name}` : attr.name}`] = attr.value;
  });
  node[':@'] = toInsert;
}

function mergeLocalAndInheritedNamespaces(local: EspacioNombres[], inherited: EspacioNombres[]): EspacioNombres[] {
  const acceptedInherited = inherited.filter(
    (inheritedNamespace) => !local.some((localNamespace) => localNamespace.prefix === inheritedNamespace.prefix)
  );
  return [...acceptedInherited, ...local];
}

function processNode(node: NodoXml, alreadyDeclaredNamespaces: EspacioNombres[], inheritedNamespaces?: EspacioNombres[]): { namespaces: EspacioNombres[] } {
  const reservedKeywords = new Set([':@', '#text', CommentNodeIdentifier]);
  let { attributes, namespaces } = parseAttributesAndNamespaces(node[':@'] ?? {});

  if (inheritedNamespaces) {
    namespaces = mergeLocalAndInheritedNamespaces(namespaces, inheritedNamespaces);
  }

  namespaces.sort(namespaceCompare);
  attributes.sort(attributeCompare);

  const tagName = Object.keys(node).find((key) => !reservedKeywords.has(key));
  const children: NodoXml[] = (tagName !== undefined ? node[tagName] : undefined) ?? [];

  insertAttributesAndNamespaces(node, attributes, namespaces);

  let i = 0;
  while (i < children.length) {
    const child = children[i];
    if (child[CommentNodeIdentifier]) {
      children.splice(i, 1);
      continue;
    }
    processNode(child, namespaces);
    i++;
  }

  return { namespaces: [...alreadyDeclaredNamespaces, ...namespaces] };
}

function processObj(obj: NodoXml[], inheritedNamespaces?: EspacioNombres[]): void {
  let i = 0;
  while (i < obj.length) {
    const node = obj[i];
    if (node[CommentNodeIdentifier]) {
      obj.splice(i, 1);
      continue;
    }
    processNode(node, [], inheritedNamespaces);
    i++;
  }
}

export function c14nCanonicalize(xml: string, options?: { inheritedNamespaces?: EspacioNombres[] }): string {
  const obj = parseXml(xml);
  processObj(obj, options?.inheritedNamespaces);
  return buildXml(obj);
}
