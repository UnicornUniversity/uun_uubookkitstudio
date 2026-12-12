// Vendored from the uubookkit plugin 0.1.3 (Unicorn, MIT): skills/uu-bookkit-managecontent/scripts/validate-uu5string.js
// (ported there from uu_businessbrickg02_ecc). Changed: the CLI part is replaced by module.exports.
"use strict";

// =============================================================================
// uu5String Validation Script
// Ported from uu_businessbrickg02_ecc - all modules inlined into a single file.
// No external dependencies beyond Node.js built-ins.
// =============================================================================

// =============================================================================
// Module 1: AST Node Classes (ast-nodes.js)
// =============================================================================

class AstNode {
  constructor(type, start, end) {
    this.type = type;
    this.start = start;
    this.end = end;
  }
}

class RootNode extends AstNode {
  constructor(start, end) {
    super("Root", start, end);
    this.children = [];
  }
}

class ElementNode extends AstNode {
  constructor(start, end) {
    super("Element", start, end);
    this.tagName = "";
    this.attributes = [];
    this.children = [];
    this.selfClosing = false;
    this.voidElement = false;
    this.openTagEnd = -1;
    this.closeTagStart = -1;
  }
}

class AttributeNode extends AstNode {
  constructor(start, end) {
    super("Attribute", start, end);
    this.name = "";
    this.value = null;
    this.rawValue = "";
  }
}

class StringValue extends AstNode {
  constructor(start, end) {
    super("StringValue", start, end);
    this.value = "";
    this.quoteChar = '"';
    this.hasUu5JsonPrefix = false;
    this.hasUu5StringPrefix = false;
    this.nestedAst = null;
    this.jsonContent = null;
  }
}

class ExpressionValue extends AstNode {
  constructor(start, end) {
    super("ExpressionValue", start, end);
    this.content = "";
    this.hasUu5JsonPrefix = false;
    this.jsonContent = null;
  }
}

class BooleanValue extends AstNode {
  constructor(start, end) {
    super("BooleanValue", start, end);
    this.value = false;
  }
}

class TextNode extends AstNode {
  constructor(start, end) {
    super("Text", start, end);
    this.content = "";
  }
}

class CommentNode extends AstNode {
  constructor(start, end) {
    super("Comment", start, end);
    this.content = "";
  }
}

class JsonNode extends AstNode {
  constructor(start, end) {
    super("Json", start, end);
    this.rawContent = "";
    this.unescapedContent = "";
    this.parsed = null;
    this.escapeLevel = 0;
    this.isValid = false;
    this.parseError = null;
  }
}

// =============================================================================
// Module 2: Parser Utilities (parser-utils.js)
// =============================================================================

class ParserUtils {
  static VOID_ELEMENTS = new Set([
    "area", "base", "br", "col", "embed", "hr", "img", "input",
    "link", "meta", "param", "source", "track", "wbr",
  ]);

  static isVoidElement(tagName) {
    return this.VOID_ELEMENTS.has(tagName.toLowerCase());
  }

  static shouldBeSelfClosing(componentName) {
    const selfClosingPatterns = [
      /Image$/i,
      /Icon$/i,
      /Input$/i,
      /^Link$/,
    ];
    return selfClosingPatterns.some((pattern) => pattern.test(componentName));
  }

  static findTagEnd(content, startPos) {
    let pos = startPos + 1;
    let inString = false;
    let stringChar = null;
    let inExpression = false;
    let braceDepth = 0;
    let escaped = false;

    while (pos < content.length) {
      const char = content[pos];

      if (escaped) {
        escaped = false;
        pos++;
        continue;
      }

      if (char === "\\") {
        escaped = true;
        pos++;
        continue;
      }

      if (!inExpression && (char === '"' || char === "'")) {
        if (!inString) {
          inString = true;
          stringChar = char;
        } else if (char === stringChar) {
          inString = false;
          stringChar = null;
        }
      }

      if (!inString && char === "{") {
        inExpression = true;
        braceDepth++;
      } else if (!inString && char === "}") {
        braceDepth--;
        if (braceDepth === 0) {
          inExpression = false;
        }
      }

      if (!inString && !inExpression && char === ">") {
        return pos;
      }

      pos++;
    }

    return -1;
  }

  static extractTagName(tagContent) {
    const trimmed = tagContent.trim();
    if (trimmed.startsWith("/")) {
      const nameMatch = /^\/([^\s/>]+)/.exec(trimmed);
      return nameMatch ? nameMatch[1] : "";
    }
    const nameMatch = /^([^\s/>]+)/.exec(trimmed);
    return nameMatch ? nameMatch[1] : "";
  }

  static findQuotedValueEnd(content, startPos, quoteChar) {
    let pos = startPos;
    let escaped = false;

    while (pos < content.length) {
      const char = content[pos];

      if (escaped) {
        escaped = false;
        pos++;
        continue;
      }

      if (char === "\\") {
        escaped = true;
        pos++;
        continue;
      }

      if (char === quoteChar) {
        return pos;
      }

      pos++;
    }

    return -1;
  }

  static extractQuotedContent(content, startPos, endPos) {
    return content.substring(startPos, endPos);
  }

  static findMatchingBrace(content, startPos) {
    let depth = 1;
    let pos = startPos + 1;
    let inString = false;
    let stringChar = null;
    let escaped = false;

    while (pos < content.length && depth > 0) {
      const char = content[pos];

      if (escaped) {
        escaped = false;
        pos++;
        continue;
      }

      if (inString && char === "\\") {
        escaped = true;
        pos++;
        continue;
      }

      if (!inString && (char === '"' || char === "'")) {
        inString = true;
        stringChar = char;
      } else if (inString && char === stringChar) {
        inString = false;
        stringChar = null;
      }

      if (!inString) {
        if (char === "{") depth++;
        if (char === "}") {
          depth--;
          if (depth === 0) {
            return pos;
          }
        }
      }

      pos++;
    }

    return -1;
  }

  static hasPrefix(content, prefix) {
    return content.trim().startsWith(prefix);
  }

  static removePrefix(content, prefix) {
    const trimmed = content.trim();
    if (trimmed.startsWith(prefix)) {
      return trimmed.substring(prefix.length);
    }
    return content;
  }

  static unescape(value) {
    return value.replace(/\\(.)/g, "$1");
  }

  static detectEscapeLevel(jsonContent, quoteChar = null, nestingLevel = 0, quoteHistory = []) {
    const doubleQuoteCount = quoteHistory.filter((q) => q === '"').length;

    let expectedEscapeLevel = doubleQuoteCount;

    if (quoteChar === '"') {
      expectedEscapeLevel = doubleQuoteCount + 1;
    }

    if (quoteChar === "'" && nestingLevel === 0 && quoteHistory.length === 0) {
      return 0;
    }

    const matches = jsonContent.match(/\\+"/g);
    if (!matches || matches.length === 0) {
      return expectedEscapeLevel;
    }

    const backslashCount = matches[0].length - 1;

    const expectedBackslashes = expectedEscapeLevel > 0 ? Math.pow(2, expectedEscapeLevel) - 1 : 0;

    if (backslashCount === expectedBackslashes) {
      return expectedEscapeLevel;
    }

    return -1;
  }

  static unescapeJson(jsonContent, escapeLevel) {
    if (escapeLevel < 0) {
      return jsonContent;
    }

    if (escapeLevel === 0) {
      return jsonContent;
    }

    let result = jsonContent;

    for (let i = 0; i < escapeLevel; i++) {
      const currentLevel = escapeLevel - i;
      const backslashCount = Math.pow(2, currentLevel) - 1;

      const backslashes = "\\\\".repeat(backslashCount);
      const pattern = new RegExp(backslashes + '"', "g");

      const nextBackslashCount = Math.pow(2, currentLevel - 1) - 1;
      const replacement = "\\".repeat(nextBackslashCount) + '"';

      result = result.replace(pattern, replacement);
    }

    return result;
  }

  static isWhitespace(char) {
    return /\s/.test(char);
  }

  static skipWhitespace(content, startPos) {
    let pos = startPos;
    while (pos < content.length && this.isWhitespace(content[pos])) {
      pos++;
    }
    return pos;
  }
}

// =============================================================================
// Module 3: Error Message Formatter (error-message-formatter.js)
// =============================================================================

class ErrorMessageFormatter {
  formatError(options, verbosity = "detailed") {
    switch (verbosity) {
      case "minimal":
        return this._formatMinimal(options);
      case "standard":
        return this._formatStandard(options);
      case "detailed":
      default:
        return this._formatDetailed(options);
    }
  }

  _formatMinimal(options) {
    const { message, position, solutions } = options;
    const mainSolution = solutions && solutions.length > 0 ? solutions[0] : null;

    if (mainSolution) {
      return `Error at position ${position}: ${message}. ${mainSolution}`;
    }
    return `Error at position ${position}: ${message}`;
  }

  _formatStandard(options) {
    const { message, position, found, solutions } = options;
    const parts = [`${message} at position ${position}.`];

    if (found) {
      parts.push(`  Found: ${found}`);
    }

    if (solutions && solutions.length > 0) {
      parts.push(`  Solution: ${solutions[0]}`);
    }

    return parts.join("\n");
  }

  _formatDetailed(options) {
    const { message, position, found, problem, solutions, note } = options;
    const parts = [`${message} at position ${position}.`];

    if (found) {
      parts.push(`  Found: ${found}`);
    }

    if (problem) {
      parts.push(`  Problem: ${problem}`);
    }

    if (solutions && solutions.length > 0) {
      solutions.forEach((solution, index) => {
        const label = solutions.length > 1 ? `Solution ${index + 1}` : "Solution";
        parts.push(`  ${label}: ${solution}`);
      });
    }

    if (note) {
      parts.push(`  \n  ${note}`);
    }

    return parts.join("\n");
  }

  truncate(str, maxLength = 100) {
    if (!str || str.length <= maxLength) {
      return str;
    }
    return str.substring(0, maxLength) + "...";
  }
}

const errorMessageFormatter = new ErrorMessageFormatter();

// =============================================================================
// Module 4: Color Scheme Values (color-scheme-values.js)
// =============================================================================

const SEMANTIC_COLOR_SCHEMES = [
  "primary", "secondary", "dim", "neutral",
  "important", "positive", "warning", "negative",
];

const BASIC_COLOR_SCHEMES = [
  "dark-blue", "blue", "light-blue", "cyan",
  "dark-green", "green", "light-green", "yellow",
  "orange", "red", "pink", "purple",
  "dark-purple", "brown", "grey", "steel",
];

const STATE_COLOR_SCHEMES = [
  "created", "initial", "active", "final",
  "alternative", "problem", "passive", "failed", "cancelled",
];

const PRIORITY_COLOR_SCHEMES = ["highest", "high", "normal", "low", "lowest", "objective"];

const ADDITIONAL_COLOR_SCHEMES = ["building", "contrast"];

const ALL_COLOR_SCHEMES = [
  ...SEMANTIC_COLOR_SCHEMES,
  ...BASIC_COLOR_SCHEMES,
  ...STATE_COLOR_SCHEMES,
  ...PRIORITY_COLOR_SCHEMES,
  ...ADDITIONAL_COLOR_SCHEMES,
];

const VALID_COLOR_SCHEMES_SET = new Set(ALL_COLOR_SCHEMES);

const ColorSchemeValues = {
  SEMANTIC_COLOR_SCHEMES,
  BASIC_COLOR_SCHEMES,
  STATE_COLOR_SCHEMES,
  PRIORITY_COLOR_SCHEMES,
  ADDITIONAL_COLOR_SCHEMES,
  ALL_COLOR_SCHEMES,
  VALID_COLOR_SCHEMES_SET,

  isValidColorScheme(value) {
    if (!value || typeof value !== "string") {
      return false;
    }
    return VALID_COLOR_SCHEMES_SET.has(value.trim());
  },

  getValidColorSchemesFormatted() {
    return (
      `\n  Semantic (most common): ${SEMANTIC_COLOR_SCHEMES.join(", ")}` +
      `\n  Basic colors: ${BASIC_COLOR_SCHEMES.join(", ")}` +
      `\n  State indicators: ${STATE_COLOR_SCHEMES.join(", ")}` +
      `\n  Priority indicators: ${PRIORITY_COLOR_SCHEMES.join(", ")}` +
      `\n  Additional: ${ADDITIONAL_COLOR_SCHEMES.join(", ")}`
    );
  },

  suggestColorScheme(invalidValue) {
    if (!invalidValue || typeof invalidValue !== "string") {
      return null;
    }

    const normalized = invalidValue.toLowerCase().trim();

    const commonMistakes = {
      success: "positive",
      error: "negative",
      danger: "negative",
      info: "neutral",
      default: "neutral",
      disabled: "dim",
      "light-gray": "grey",
      "dark-gray": "grey",
      gray: "grey",
    };

    if (commonMistakes[normalized]) {
      return commonMistakes[normalized];
    }

    for (const validValue of ALL_COLOR_SCHEMES) {
      if (validValue.includes(normalized) || normalized.includes(validValue)) {
        return validValue;
      }
    }

    for (const validValue of SEMANTIC_COLOR_SCHEMES) {
      if (validValue.startsWith(normalized.substring(0, 3))) {
        return validValue;
      }
    }

    return null;
  },
};

// =============================================================================
// Module 5: Uu5 Parser (uu5-parser.js)
// =============================================================================

class Uu5Parser {
  constructor(nestingLevel = 0, quoteHistory = []) {
    this.content = "";
    this.pos = 0;
    this.errors = [];
    this.nestingLevel = nestingLevel;
    this.quoteHistory = quoteHistory;
  }

  parse(content) {
    this.content = content;
    this.pos = 0;
    this.errors = [];

    const trimmed = content.trim();
    if (trimmed.startsWith("<uu5string/>")) {
      this.content = trimmed.substring(12);
    }

    const root = new RootNode(0, this.content.length);
    this._parseChildren(root);

    return root;
  }

  _parseChildren(parent, stopTag = null) {
    while (this.pos < this.content.length) {
      const char = this.content[this.pos];

      if (char === "<") {
        if (this.content.substr(this.pos, 4) === "<!--") {
          const comment = this._parseComment();
          if (comment) {
            parent.children.push(comment);
          }
          continue;
        }

        if (this.content[this.pos + 1] === "/") {
          const closingTagName = this._peekClosingTagName();
          if (stopTag && closingTagName === stopTag) {
            return;
          }
          const tagEnd = ParserUtils.findTagEnd(this.content, this.pos);
          if (tagEnd !== -1) {
            this.pos = tagEnd + 1;
          } else {
            this.pos++;
          }
          continue;
        }

        const element = this._parseElement();
        if (element) {
          parent.children.push(element);
        }
        continue;
      }

      const text = this._parseText(stopTag);
      if (text && text.content.length > 0) {
        parent.children.push(text);
      }
    }
  }

  _parseElement() {
    const start = this.pos;
    const tagEnd = ParserUtils.findTagEnd(this.content, start);

    if (tagEnd === -1) {
      this.errors.push({ type: "unclosed_tag", position: start });
      this.pos++;
      return null;
    }

    const tagContent = this.content.substring(start + 1, tagEnd);
    const isSelfClosing = this.content[tagEnd - 1] === "/";

    const element = new ElementNode(start, tagEnd);
    element.tagName = ParserUtils.extractTagName(tagContent);
    element.selfClosing = isSelfClosing;
    element.voidElement = ParserUtils.isVoidElement(element.tagName);
    element.openTagEnd = tagEnd;

    this._parseAttributes(element, tagContent);

    this.pos = tagEnd + 1;

    if (isSelfClosing || element.voidElement) {
      element.end = tagEnd;
      return element;
    }

    const childrenStart = this.pos;
    this._parseChildren(element, element.tagName);

    const closingTagStart = this.pos;
    if (this.content[this.pos] === "<" && this.content[this.pos + 1] === "/") {
      const closingTagEnd = ParserUtils.findTagEnd(this.content, this.pos);
      if (closingTagEnd !== -1) {
        element.closeTagStart = closingTagStart;
        element.end = closingTagEnd;
        this.pos = closingTagEnd + 1;
      } else {
        element.end = this.content.length;
      }
    } else {
      element.end = this.pos;
    }

    return element;
  }

  _parseAttributes(element, tagContent) {
    const tagNameEnd = tagContent.search(/[\s/>]/);
    if (tagNameEnd === -1) {
      return;
    }

    let attrContent = tagContent.substring(tagNameEnd);
    if (attrContent.trim().endsWith("/")) {
      attrContent = attrContent.substring(0, attrContent.lastIndexOf("/"));
    }

    let pos = 0;
    while (pos < attrContent.length) {
      pos = ParserUtils.skipWhitespace(attrContent, pos);
      if (pos >= attrContent.length) break;

      const nameMatch = /^([a-zA-Z][a-zA-Z0-9]*)\s*=\s*/.exec(attrContent.substring(pos));
      if (!nameMatch) {
        pos++;
        continue;
      }

      const attrName = nameMatch[1];
      pos += nameMatch[0].length;

      const attrStart = element.start + tagNameEnd + pos - nameMatch[0].length;
      const attribute = new AttributeNode(attrStart, -1);
      attribute.name = attrName;

      const delimiter = attrContent[pos];

      if (delimiter === "{") {
        const exprEnd = ParserUtils.findMatchingBrace(attrContent, pos);
        if (exprEnd === -1) {
          this.errors.push({ type: "unclosed_expression", position: attrStart, attribute: attrName });
          pos++;
          continue;
        }

        const exprContent = attrContent.substring(pos + 1, exprEnd);
        const exprValue = new ExpressionValue(
          attrStart + nameMatch[0].length,
          attrStart + nameMatch[0].length + (exprEnd - pos) + 1,
        );
        exprValue.content = exprContent;

        if (ParserUtils.hasPrefix(exprContent, "<uu5json/>")) {
          exprValue.hasUu5JsonPrefix = true;
          const jsonContent = ParserUtils.removePrefix(exprContent, "<uu5json/>");
          exprValue.jsonContent = this._parseJson(
            jsonContent,
            exprValue.start,
            exprValue.end,
            null,
            this.nestingLevel,
            this.quoteHistory,
          );
        }

        attribute.value = exprValue;
        attribute.rawValue = attrContent.substring(pos, exprEnd + 1);
        attribute.end = attrStart + nameMatch[0].length + (exprEnd - pos) + 1;
        pos = exprEnd + 1;
      } else if (delimiter === '"' || delimiter === "'") {
        const valueStart = pos + 1;
        const valueEnd = ParserUtils.findQuotedValueEnd(attrContent, valueStart, delimiter);

        if (valueEnd === -1) {
          this.errors.push({ type: "unclosed_attribute", position: attrStart, attribute: attrName });
          pos++;
          continue;
        }

        const stringContent = ParserUtils.extractQuotedContent(attrContent, valueStart, valueEnd);
        const stringValue = new StringValue(
          attrStart + nameMatch[0].length,
          attrStart + nameMatch[0].length + (valueEnd - pos) + 1,
        );
        stringValue.value = stringContent;
        stringValue.quoteChar = delimiter;

        if (ParserUtils.hasPrefix(stringContent, "<uu5json/>")) {
          stringValue.hasUu5JsonPrefix = true;
          const jsonContent = ParserUtils.removePrefix(stringContent, "<uu5json/>");
          stringValue.jsonContent = this._parseJson(
            jsonContent,
            stringValue.start,
            stringValue.end,
            delimiter,
            this.nestingLevel,
            this.quoteHistory,
          );
        }

        if (ParserUtils.hasPrefix(stringContent, "<uu5string/>")) {
          stringValue.hasUu5StringPrefix = true;
          const nestedContent = ParserUtils.removePrefix(stringContent, "<uu5string/>");
          const newQuoteHistory = [...this.quoteHistory, delimiter];
          const nestedParser = new Uu5Parser(this.nestingLevel + 1, newQuoteHistory);
          stringValue.nestedAst = nestedParser.parse(nestedContent);
          this.errors.push(...nestedParser.errors);
        }

        attribute.value = stringValue;
        attribute.rawValue = delimiter + stringContent + delimiter;
        attribute.end = attrStart + nameMatch[0].length + (valueEnd - pos) + 1;
        pos = valueEnd + 1;
      } else if (/^(true|false)\b/.test(attrContent.substring(pos))) {
        const boolMatch = /^(true|false)\b/.exec(attrContent.substring(pos));
        const boolValue = new BooleanValue(
          attrStart + nameMatch[0].length,
          attrStart + nameMatch[0].length + boolMatch[0].length,
        );
        boolValue.value = boolMatch[1] === "true";

        attribute.value = boolValue;
        attribute.rawValue = boolMatch[1];
        attribute.end = boolValue.end;
        pos += boolMatch[0].length;
      } else if (/^\d/.test(attrContent.substring(pos))) {
        const numMatch = /^(\d+(\.\d+)?)\b/.exec(attrContent.substring(pos));
        if (numMatch) {
          const stringValue = new StringValue(
            attrStart + nameMatch[0].length,
            attrStart + nameMatch[0].length + numMatch[0].length,
          );
          stringValue.value = numMatch[1];
          stringValue.quoteChar = "";

          attribute.value = stringValue;
          attribute.rawValue = numMatch[1];
          attribute.end = stringValue.end;
          pos += numMatch[0].length;
        } else {
          pos++;
          continue;
        }
      } else {
        pos++;
        continue;
      }

      element.attributes.push(attribute);
    }
  }

  _parseJson(jsonContent, start, end, quoteChar = null, nestingLevel = 0, quoteHistory = []) {
    const jsonNode = new JsonNode(start, end);
    jsonNode.rawContent = jsonContent.trim();

    jsonNode.escapeLevel = ParserUtils.detectEscapeLevel(jsonNode.rawContent, quoteChar, nestingLevel, quoteHistory);

    jsonNode.unescapedContent = ParserUtils.unescapeJson(jsonNode.rawContent, jsonNode.escapeLevel);

    try {
      jsonNode.parsed = JSON.parse(jsonNode.unescapedContent);
      jsonNode.isValid = true;
    } catch (e) {
      jsonNode.isValid = false;
      jsonNode.parseError = e.message;
    }

    return jsonNode;
  }

  _parseText(stopTag) {
    const start = this.pos;
    let content = "";

    while (this.pos < this.content.length) {
      const char = this.content[this.pos];

      if (char === "<") {
        if (stopTag && this.content[this.pos + 1] === "/") {
          const closingTagName = this._peekClosingTagName();
          if (closingTagName === stopTag) {
            break;
          }
        }
        break;
      }

      content += char;
      this.pos++;
    }

    const text = new TextNode(start, this.pos);
    text.content = content;
    return text;
  }

  _parseComment() {
    const start = this.pos;
    const commentEnd = this.content.indexOf("-->", start + 4);

    if (commentEnd === -1) {
      this.errors.push({ type: "unclosed_comment", position: start });
      this.pos++;
      return null;
    }

    const comment = new CommentNode(start, commentEnd + 3);
    comment.content = this.content.substring(start + 4, commentEnd);
    this.pos = commentEnd + 3;

    return comment;
  }

  _peekClosingTagName() {
    if (this.content[this.pos] !== "<" || this.content[this.pos + 1] !== "/") {
      return "";
    }

    const tagEnd = ParserUtils.findTagEnd(this.content, this.pos);
    if (tagEnd === -1) {
      return "";
    }

    const tagContent = this.content.substring(this.pos + 2, tagEnd);
    return ParserUtils.extractTagName(tagContent);
  }
}

// =============================================================================
// Module 6: Structure Validator (structure-validator.js)
// =============================================================================

class StructureValidator {
  validate(ast, originalContent, verbosity = "detailed") {
    const errors = [];
    const warnings = [];
    this.verbosity = verbosity;

    if (/<\/uu5string>/.test(originalContent)) {
      const match = /<\/uu5string>/.exec(originalContent);
      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "forbidden_closing_tag",
            message: "Forbidden closing tag </uu5string> found",
            position: match.index,
            problem: "uu5String only uses the opening <uu5string/> prefix and NEVER has a closing tag",
            solutions: ["Remove the </uu5string> closing tag"],
            note:
              'Correct usage: uu5String="<uu5string/><div>Content</div>"\n' +
              '  Incorrect: uu5String="<uu5string/><div>Content</div></uu5string>"',
          },
          this.verbosity,
        ),
      );
    }

    this._validateNode(ast, originalContent, errors, warnings);

    return { errors, warnings };
  }

  _validateNode(node, originalContent, errors, warnings) {
    if (node.type === "Element") {
      this._validateElement(node, originalContent, errors, warnings);
    }

    if (node.children) {
      for (const child of node.children) {
        this._validateNode(child, originalContent, errors, warnings);
      }
    }

    if (node.attributes) {
      for (const attr of node.attributes) {
        if (attr.value && attr.value.nestedAst) {
          this._validateNode(attr.value.nestedAst, originalContent, errors, warnings);
        }
      }
    }
  }

  _validateElement(element, originalContent, errors, warnings) {
    if (element.voidElement && !element.selfClosing) {
      const tagSnippet = this._extractTagSnippet(originalContent, element.start, element.openTagEnd);
      const attrContent = this._extractAttributeContent(element);

      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "void_element_not_self_closed",
            message: `Self-closing HTML tag "${element.tagName}" is not properly closed`,
            position: element.start,
            found: tagSnippet,
            problem: `HTML void elements like <${element.tagName}> must be self-closed with a trailing slash in JSX`,
            solutions: [`Use <${element.tagName}${attrContent}/> instead of <${element.tagName}${attrContent}>`],
            note: `Common void elements: ${Array.from(ParserUtils.VOID_ELEMENTS).join(", ")}`,
          },
          this.verbosity,
        ),
      );
      return;
    }

    if (!element.selfClosing && !element.voidElement && ParserUtils.shouldBeSelfClosing(element.tagName)) {
      const hasNonWhitespaceChildren = element.children.some(
        (child) => child.type !== "Text" || child.content.trim().length > 0,
      );

      if (!hasNonWhitespaceChildren) {
        const tagSnippet = this._extractTagSnippet(originalContent, element.start, element.openTagEnd);
        const attrContent = this._extractAttributeContent(element);
        const closingTag =
          element.closeTagStart !== -1
            ? this._extractTagSnippet(originalContent, element.closeTagStart, element.end)
            : "";

        errors.push(
          errorMessageFormatter.formatError(
            {
              type: "component_should_be_self_closed",
              message: `Component "${element.tagName}" should be self-closing`,
              position: element.start,
              found: `${tagSnippet}...${closingTag}`,
              problem: "Self-closing components should use /> syntax when they have no children",
              solutions: [`Use <${element.tagName}${attrContent}/>`],
              note: "Components like Image, Icon, and other leaf components should be self-closed.",
            },
            this.verbosity,
          ),
        );
      }
    }

    if (!element.selfClosing && !element.voidElement && element.closeTagStart === -1) {
      const tagSnippet = this._extractTagSnippet(originalContent, element.start, element.openTagEnd);

      if (ParserUtils.shouldBeSelfClosing(element.tagName)) {
        const attrContent = this._extractAttributeContent(element);
        errors.push(
          errorMessageFormatter.formatError(
            {
              type: "component_should_be_self_closed",
              message: `Component "${element.tagName}" should be self-closing`,
              position: element.start,
              found: tagSnippet,
              problem: "Self-closing components should use /> syntax and not have a closing tag",
              solutions: [`Use <${element.tagName}${attrContent}/>`],
              note: "Components like Image, Icon, and other leaf components should be self-closed.",
            },
            this.verbosity,
          ),
        );
      } else {
        errors.push(
          errorMessageFormatter.formatError(
            {
              type: "tag_not_closed",
              message: `Tag ${element.tagName} is not closed`,
              position: element.start,
            },
            this.verbosity,
          ),
        );
      }
    }
  }

  _extractTagSnippet(content, start, end) {
    const snippet = content.substring(start, end + 1);
    return snippet.length > 80 ? snippet.substring(0, 77) + "..." : snippet;
  }

  _extractAttributeContent(element) {
    if (element.attributes.length === 0) {
      return "";
    }

    const attrStrings = element.attributes.map((attr) => {
      return ` ${attr.name}=${attr.rawValue}`;
    });

    const combined = attrStrings.join("");
    return combined.length > 50 ? " " + combined.substring(0, 47).trim() + "..." : combined;
  }
}

const structureValidator = new StructureValidator();

// =============================================================================
// Module 7: Attribute Validator (attribute-validator.js)
// =============================================================================

class AttributeValidator {
  validate(ast, originalContent, verbosity = "detailed") {
    const errors = [];
    const warnings = [];
    this.verbosity = verbosity;

    this._validateNode(ast, originalContent, errors, warnings);

    return { errors, warnings };
  }

  _validateNode(node, originalContent, errors, warnings) {
    if (node.type === "Element" && node.attributes) {
      for (const attr of node.attributes) {
        this._validateAttribute(attr, originalContent, errors, warnings);
      }
    }

    if (node.children) {
      for (const child of node.children) {
        this._validateNode(child, originalContent, errors, warnings);
      }
    }

    if (node.attributes) {
      for (const attr of node.attributes) {
        if (attr.value && attr.value.nestedAst) {
          this._validateNode(attr.value.nestedAst, originalContent, errors, warnings);
        }
      }
    }
  }

  _validateAttribute(attr, originalContent, errors, warnings) {
    if (!attr.value) return;

    if (attr.value.type === "StringValue") {
      this._validateStringValue(attr, originalContent, errors, warnings);
    } else if (attr.value.type === "ExpressionValue") {
      this._validateExpressionValue(attr, originalContent, errors, warnings);
    }
  }

  _validateStringValue(attr, originalContent, errors, warnings) {
    const stringValue = attr.value;
    const value = stringValue.value;
    const quoteChar = stringValue.quoteChar;

    if (!quoteChar) return;

    const unescapedQuotes = this._findUnescapedQuotes(value, quoteChar);

    if (unescapedQuotes.sameQuote !== -1) {
      const oppositeQuote = quoteChar === '"' ? "'" : '"';
      const snippet = value.length > 50 ? value.substring(0, 50) + "..." : value;
      const preContext = value.substring(0, Math.min(unescapedQuotes.sameQuote, value.length));
      const postContext = value.substring(
        unescapedQuotes.sameQuote + 1,
        Math.min(unescapedQuotes.sameQuote + 20, value.length),
      );
      const truncatedValue = this._truncate(value, 100);
      const truncatedEscaped = this._truncate(
        value.replace(new RegExp(quoteChar, "g"), "\\" + quoteChar),
        100,
      );
      const truncatedEntities = this._truncate(
        value.replace(new RegExp(quoteChar, "g"), quoteChar === '"' ? "&quot;" : "&apos;"),
        100,
      );

      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "unescaped_quote",
            message: `Unescaped ${quoteChar === '"' ? "double" : "single"} quote detected in attribute "${attr.name}"`,
            position: attr.start + unescapedQuotes.sameQuote,
            found: `${attr.name}=${quoteChar}${snippet}${quoteChar}`,
            problem: `Quote appears at: "${preContext}[HERE]${postContext}"`,
            solutions: [
              `Use ${oppositeQuote} to wrap the value: ${attr.name}=${oppositeQuote}${truncatedValue}${oppositeQuote}`,
              `Escape the quote: ${attr.name}=${quoteChar}${truncatedEscaped}${quoteChar}`,
              `Use HTML entities: ${attr.name}=${quoteChar}${truncatedEntities}${quoteChar}`,
            ],
          },
          this.verbosity,
        ),
      );
      return;
    }

    if (unescapedQuotes.sameQuote !== -1 && unescapedQuotes.oppositeQuotes.length > 0) {
      const oppositeQuote = quoteChar === '"' ? "'" : '"';
      const snippet = value.length > 50 ? value.substring(0, 50) + "..." : value;
      const truncatedEntities = this._truncate(
        value.replace(/"/g, "&quot;").replace(/'/g, "&apos;"),
        100,
      );
      const truncatedEscaped = this._truncate(
        value.replace(new RegExp(quoteChar, "g"), "\\" + quoteChar),
        100,
      );
      const truncatedTemplate = this._truncate(value, 100);

      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "quote_conflict",
            message: `Quote conflict detected in attribute "${attr.name}"`,
            position: attr.start,
            found: `${attr.name}=${quoteChar}${snippet}${quoteChar}`,
            problem: `Attribute contains both ${quoteChar === '"' ? "double" : "single"} and ${oppositeQuote === '"' ? "double" : "single"} quotes. This makes it impossible to switch quote styles.`,
            solutions: [
              `Use HTML entities: ${attr.name}=${quoteChar}${truncatedEntities}${quoteChar}`,
              `Escape the quotes: ${attr.name}=${quoteChar}${truncatedEscaped}${quoteChar}`,
              `Use JSX expression with template literals: ${attr.name}={\`${truncatedTemplate}\`}`,
            ],
          },
          this.verbosity,
        ),
      );
    }
  }

  _validateExpressionValue(attr, originalContent, errors, warnings) {
    const exprValue = attr.value;
    const content = exprValue.content.trim();

    if (!content) return;

    const hasUu5JsonPrefix = content.startsWith("<uu5json/>");

    const looksLikeJson = content.startsWith("[") || content.startsWith("{");

    if (looksLikeJson && !hasUu5JsonPrefix) {
      const hasJsonCharacteristics =
        (content.includes('"') || content.includes("'")) &&
        (content.includes(":") || content.includes(","));

      if (hasJsonCharacteristics) {
        const contentSnippet = content.length > 50 ? content.substring(0, 50) + "..." : content;
        errors.push(
          errorMessageFormatter.formatError(
            {
              type: "missing_uu5json_prefix",
              message: `JSX expression in attribute "${attr.name}" appears to contain JSON but is missing the <uu5json/> prefix`,
              position: attr.start,
              found: `${attr.name}={${contentSnippet}}`,
              solutions: [`Use: ${attr.name}={<uu5json/>${contentSnippet}}`],
            },
            this.verbosity,
          ),
        );
      }
    }
  }

  _findUnescapedQuotes(value, quoteChar) {
    const oppositeQuote = quoteChar === '"' ? "'" : '"';
    let pos = 0;
    let escaped = false;
    let sameQuote = -1;
    const oppositeQuotes = [];

    while (pos < value.length) {
      const char = value[pos];

      if (escaped) {
        escaped = false;
        pos++;
        continue;
      }

      if (char === "\\") {
        escaped = true;
        pos++;
        continue;
      }

      if (char === quoteChar && sameQuote === -1) {
        sameQuote = pos;
      }

      if (char === oppositeQuote) {
        oppositeQuotes.push(pos);
      }

      pos++;
    }

    return { sameQuote, oppositeQuotes };
  }

  _truncate(str, maxLength = 100) {
    if (!str || str.length <= maxLength) {
      return str;
    }
    return str.substring(0, maxLength) + "...";
  }
}

const attributeValidator = new AttributeValidator();

// =============================================================================
// Module 8: JSON Validator (json-validator.js)
// =============================================================================

class JsonValidator {
  validate(ast, originalContent, verbosity = "detailed") {
    const errors = [];
    const warnings = [];
    this.verbosity = verbosity;

    this._validateNode(ast, originalContent, errors, warnings);

    return { errors, warnings };
  }

  _validateNode(node, originalContent, errors, warnings) {
    if (node.type === "Element" && node.attributes) {
      for (const attr of node.attributes) {
        if (attr.value && attr.value.jsonContent) {
          this._validateJsonNode(attr.value.jsonContent, attr.name, attr.start, errors, warnings);
        }
      }
    }

    if (node.children) {
      for (const child of node.children) {
        this._validateNode(child, originalContent, errors, warnings);
      }
    }

    if (node.attributes) {
      for (const attr of node.attributes) {
        if (attr.value && attr.value.nestedAst) {
          this._validateNode(attr.value.nestedAst, originalContent, errors, warnings);
        }
      }
    }
  }

  _validateJsonNode(jsonNode, attrName, position, errors, warnings) {
    if (!jsonNode.rawContent || !jsonNode.rawContent.trim()) {
      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "empty_json",
            message: `Empty JSON in attribute "${attrName}"`,
            position,
          },
          this.verbosity,
        ),
      );
      return;
    }

    if (/<uu5json\s*\/>/.test(jsonNode.rawContent)) {
      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "nested_uu5json_prefix",
            message: `Invalid JSON in attribute "${attrName}": Nested <uu5json/> prefix detected inside JSON content`,
            position,
            problem:
              "The <uu5json/> prefix should ONLY appear at the attribute level, not within the JSON structure itself.",
            solutions: [
              'Use pure JSON after prefix: data=\'<uu5json/>[{"style":{"bold":true}}]\' - CORRECT',
              'NOT nested prefixes: data=\'<uu5json/>[{"style":<uu5json/>{"bold":true}}]\' - WRONG',
            ],
            note: 'Rule: Once you use <uu5json/> for an attribute, write PURE JSON only - no more <uu5json/> prefixes inside. All nested objects and arrays are regular JSON: {"key": "value"}, not {"key": <uu5json/>"value"}',
          },
          this.verbosity,
        ),
      );
      return;
    }

    const commonErrors = this._checkCommonJsonErrors(jsonNode.unescapedContent, attrName, position);
    if (commonErrors.length > 0) {
      errors.push(...commonErrors);
      return;
    }

    if (!jsonNode.isValid) {
      const errorMsg = this._formatJsonParseError(jsonNode.parseError, jsonNode.unescapedContent, attrName, position);
      errors.push(errorMsg);
    }
  }

  _checkCommonJsonErrors(jsonStr, attrName, position) {
    const errors = [];

    if (this._hasSingleQuotedStrings(jsonStr)) {
      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "json_single_quotes",
            message: `Invalid JSON in attribute "${attrName}": JSON strings must use double quotes, not single quotes`,
            position,
          },
          this.verbosity,
        ),
      );
    }

    if (this._hasUnquotedKeys(jsonStr)) {
      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "json_unquoted_keys",
            message: `Invalid JSON in attribute "${attrName}": Object keys must be quoted with double quotes`,
            position,
          },
          this.verbosity,
        ),
      );
    }

    if (/,\s*[}\]]/.test(jsonStr)) {
      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "json_trailing_comma",
            message: `Invalid JSON in attribute "${attrName}": Trailing commas are not allowed in JSON`,
            position,
          },
          this.verbosity,
        ),
      );
    }

    const balanceResult = this._checkJsonBalance(jsonStr);
    if (!balanceResult.balanced) {
      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "json_unbalanced",
            message: `Invalid JSON in attribute "${attrName}": ${balanceResult.error}`,
            position,
          },
          this.verbosity,
        ),
      );
    }

    return errors;
  }

  _hasSingleQuotedStrings(jsonStr) {
    const singleQuotePattern = /'[^']*'(?=\s*[,:\]}])/;
    return singleQuotePattern.test(jsonStr);
  }

  _hasUnquotedKeys(jsonStr) {
    const unquotedKeyPattern = /\{\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/;
    const match = unquotedKeyPattern.exec(jsonStr);
    if (!match) return false;

    const beforeKey = jsonStr.substring(0, match.index + 1);
    const lastQuote = Math.max(beforeKey.lastIndexOf('"'), beforeKey.lastIndexOf("'"));
    const lastBrace = beforeKey.lastIndexOf("{");

    return lastQuote <= lastBrace;
  }

  _checkJsonBalance(jsonStr) {
    let braceCount = 0;
    let bracketCount = 0;
    let inString = false;
    let escaped = false;

    for (let i = 0; i < jsonStr.length; i++) {
      const char = jsonStr[i];

      if (escaped) {
        escaped = false;
        continue;
      }

      if (char === "\\") {
        escaped = true;
        continue;
      }

      if (char === '"') {
        inString = !inString;
        continue;
      }

      if (inString) continue;

      if (char === "{") braceCount++;
      if (char === "}") braceCount--;
      if (char === "[") bracketCount++;
      if (char === "]") bracketCount--;

      if (braceCount < 0) {
        return { balanced: false, error: "Unexpected closing brace '}'" };
      }
      if (bracketCount < 0) {
        return { balanced: false, error: "Unexpected closing bracket ']'" };
      }
    }

    if (braceCount > 0) {
      return { balanced: false, error: `Missing ${braceCount} closing brace${braceCount > 1 ? "s" : ""} '}'` };
    }
    if (bracketCount > 0) {
      return { balanced: false, error: `Missing ${bracketCount} closing bracket${bracketCount > 1 ? "s" : ""} ']'` };
    }

    return { balanced: true, error: null };
  }

  _formatJsonParseError(parseError, jsonStr, attrName, position) {
    let errorMsg = `Invalid JSON syntax in attribute "${attrName}" at position ${position}: ${parseError}`;

    const posMatch = /position (\d+)/.exec(parseError);
    if (posMatch) {
      const errorPos = parseInt(posMatch[1], 10);
      const context = this._getJsonErrorContext(jsonStr, errorPos);
      if (context) {
        errorMsg += `\n${context}`;
      }
    }

    return errorMsg;
  }

  _getJsonErrorContext(jsonStr, errorPos) {
    const start = Math.max(0, errorPos - 20);
    const end = Math.min(jsonStr.length, errorPos + 20);
    const context = jsonStr.substring(start, end);
    const caretPos = errorPos - start;

    return `Near: ...${context}...\n${" ".repeat(caretPos + 10)}^`;
  }
}

const jsonValidator = new JsonValidator();

// =============================================================================
// Module 9: Component Validator (component-validator.js)
// =============================================================================

class ComponentValidator {
  validate(ast, originalContent, availableBrickTags = null, verbosity = "detailed") {
    const errors = [];
    const warnings = [];
    this.verbosity = verbosity;

    const foundBricks = new Set();
    this._validateNode(ast, originalContent, availableBrickTags, foundBricks, errors, warnings);

    return { errors, warnings };
  }

  _validateNode(node, originalContent, availableBrickTags, foundBricks, errors, warnings) {
    if (availableBrickTags && node.type === "Element" && node.tagName.includes(".")) {
      this._validateComponent(node, originalContent, availableBrickTags, foundBricks, errors, warnings);
    }

    if (node.type === "Element" && node.attributes) {
      this._validateInlineStyle(node, originalContent, errors, warnings);
    }

    if (node.children) {
      for (const child of node.children) {
        this._validateNode(child, originalContent, availableBrickTags, foundBricks, errors, warnings);
      }
    }

    if (node.attributes) {
      for (const attr of node.attributes) {
        if (attr.value && attr.value.nestedAst) {
          this._validateNode(attr.value.nestedAst, originalContent, availableBrickTags, foundBricks, errors, warnings);
        }
      }
    }
  }

  _validateComponent(element, originalContent, availableBrickTags, foundBricks, errors, warnings) {
    const brickTag = element.tagName;

    if (!foundBricks.has(brickTag)) {
      foundBricks.add(brickTag);

      if (!availableBrickTags.has(brickTag)) {
        const isNestedComponent = (brickTag.match(/\./g) || []).length > 1;

        if (isNestedComponent) {
          warnings.push(
            errorMessageFormatter.formatError(
              {
                type: "nested_component_not_found",
                message: `Nested component "${brickTag}" is used but not found in the available bricks`,
                position: element.start,
                problem: "This may be a child component that needs to be used within the correct parent component",
                solutions: [
                  "Verify it's used within the correct parent component",
                  "Check if the component name is correct",
                ],
              },
              this.verbosity,
            ),
          );
        } else {
          warnings.push(
            errorMessageFormatter.formatError(
              {
                type: "component_not_found",
                message: `Component "${brickTag}" is used but not found in the available bricks`,
                position: element.start,
                problem:
                  "The component may not exist, have an incorrect name, or bricks may not be synchronized",
                solutions: [
                  "Verify the component tag name exists and is correct",
                  "Check if the bricks are synchronized with the current codebase",
                ],
              },
              this.verbosity,
            ),
          );
        }
        return;
      }
    }

    const brick = availableBrickTags.get(brickTag);
    if (!brick || !brick.properties) return;

    this._validateRequiredAttributes(element, brick.properties, errors);

    this._validateAttributeValues(element, brick.properties, errors, warnings);
  }

  _validateRequiredAttributes(element, properties, errors) {
    const requiredProps = [];
    for (const [propName, propDef] of Object.entries(properties)) {
      if (propDef.required === "true") {
        requiredProps.push(propName);
      }
    }

    if (requiredProps.length === 0) return;

    const presentAttributes = new Set(element.attributes.map((attr) => attr.name));

    const missingAttributes = requiredProps.filter((reqProp) => !presentAttributes.has(reqProp));

    if (missingAttributes.length > 0) {
      const attrContent = this._extractAttributeContent(element);
      const tagSnippet = attrContent.length > 60 ? attrContent.substring(0, 60) + "..." : attrContent;

      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "missing_required_attributes",
            message: `Component "${element.tagName}" is missing required attribute(s)`,
            position: element.start,
            found: `<${element.tagName}${tagSnippet}>`,
            problem: `Missing required attributes: ${missingAttributes.join(", ")}`,
            solutions: [`Add the missing attribute(s) to the component: ${missingAttributes.join(", ")}`],
          },
          this.verbosity,
        ),
      );
    }
  }

  _validateAttributeValues(element, properties, errors, warnings) {
    for (const attr of element.attributes) {
      const propDef = properties[attr.name];
      if (!propDef || !propDef.type) continue;

      const propType = propDef.type.toLowerCase();

      const usesJsxExpression = attr.value && attr.value.type === "ExpressionValue";

      if (this._isColorSchemeType(propType)) {
        this._validateColorSchemeValue(element, attr, errors);
      }

      if (this._isPrimitiveNumberType(propType) && usesJsxExpression) {
        const attrContent = this._extractAttributeContent(element);
        const tagSnippet = attrContent.length > 60 ? attrContent.substring(0, 60) + "..." : attrContent;

        warnings.push(
          errorMessageFormatter.formatError(
            {
              type: "primitive_number_type_with_braces",
              message: `Component "${element.tagName}" has incorrect value for primitive type attribute "${attr.name}"`,
              position: element.start,
              found: `<${element.tagName}${tagSnippet}>`,
              problem: `Attribute "${attr.name}" has type "${propDef.type}" and should NOT use curly braces {}. Current (WRONG): ${attr.name}=${attr.rawValue}`,
              solutions: [
                `Use direct number: ${attr.name}=300 - CORRECT`,
                `Use string with unit: ${attr.name}="300px" - CORRECT`,
                `Use string expression: ${attr.name}="8px 12px" - CORRECT`,
              ],
              note:
                `Correct usage for unit/number types:\n` +
                `  - With curly braces: ${attr.name}={300} - WRONG (causes zero value)\n` +
                `  - Direct number: ${attr.name}=300 - CORRECT\n` +
                `  - String with unit: ${attr.name}="300px" - CORRECT\n` +
                `  - String expression: ${attr.name}="8px 12px" - CORRECT\n` +
                `  \n` +
                `  Rule: Primitive number/unit values should be unquoted numbers or quoted strings, NOT JSX expressions.`,
            },
            this.verbosity,
          ),
        );
      }

      if (this._isPrimitiveBooleanType(propType)) {
        const usesQuotes = attr.value && attr.value.type === "StringValue" && attr.value.quoteChar;

        if (usesJsxExpression || usesQuotes) {
          const attrContent = this._extractAttributeContent(element);
          const tagSnippet = attrContent.length > 60 ? attrContent.substring(0, 60) + "..." : attrContent;

          warnings.push(
            errorMessageFormatter.formatError(
              {
                type: "primitive_boolean_type_with_quotes",
                message: `Component "${element.tagName}" has incorrect value for boolean attribute "${attr.name}"`,
                position: element.start,
                found: `<${element.tagName}${tagSnippet}>`,
                problem: `Attribute "${attr.name}" has type "${propDef.type}" and should NOT use quotes or curly braces. Current (WRONG): ${attr.name}=${attr.rawValue}`,
                solutions: [`Use direct value: ${attr.name}=true - CORRECT`],
                note:
                  `Correct usage for boolean types:\n` +
                  `  - Quoted: ${attr.name}="true" - WRONG\n` +
                  `  - JSX expression: ${attr.name}={true} - WRONG\n` +
                  `  - Direct value: ${attr.name}=true - CORRECT\n` +
                  `  \n` +
                  `  Rule: Boolean values should be unquoted: true or false, NOT {true} or "true".`,
              },
              this.verbosity,
            ),
          );
        }
      }
    }
  }

  _validateInlineStyle(element, originalContent, errors, warnings) {
    const styleAttr = element.attributes.find((attr) => attr.name === "style");
    if (!styleAttr || !styleAttr.value) return;

    if (element.tagName.includes(".")) return;

    if (/^[A-Z]/.test(element.tagName)) return;

    if (styleAttr.value.hasUu5JsonPrefix) return;

    if (styleAttr.value.type === "StringValue") {
      const styleValue = styleAttr.value.value;

      if (styleValue.includes(":") && styleValue.trim().length > 0) {
        errors.push(
          errorMessageFormatter.formatError(
            {
              type: "css_inline_style",
              message: `Inline style attribute (in <${element.tagName}>) uses CSS string syntax`,
              position: styleAttr.start,
              problem: "HTML inline styles in React require JavaScript objects with camelCase properties",
              solutions: [
                'Use <uu5json/> with React-style properties: style="<uu5json/>{\\"fontSize\\": \\"18px\\", \\"color\\": \\"red\\"}"',
                'NOT CSS syntax: style="font-size: 18px; color: red;"',
              ],
            },
            this.verbosity,
          ),
        );
      }
    }
  }

  _isPrimitiveNumberType(propType) {
    const numberKeywords = ["number", "unit"];
    return numberKeywords.some((keyword) => propType.includes(keyword));
  }

  _isPrimitiveBooleanType(propType) {
    return propType.includes("boolean");
  }

  _isColorSchemeType(propType) {
    return propType.includes("colorscheme");
  }

  _validateColorSchemeValue(element, attr, errors) {
    if (!attr.value) return;

    let colorSchemeValue = null;

    if (attr.value.type === "StringValue") {
      colorSchemeValue = attr.value.value;
    } else if (attr.value.type === "UnquotedValue") {
      colorSchemeValue = attr.value.value;
    }

    if (!colorSchemeValue) return;

    if (!ColorSchemeValues.isValidColorScheme(colorSchemeValue)) {
      const attrContent = this._extractAttributeContent(element);
      const tagSnippet = attrContent.length > 60 ? attrContent.substring(0, 60) + "..." : attrContent;

      const suggestion = ColorSchemeValues.suggestColorScheme(colorSchemeValue);
      const suggestionText = suggestion ? `\n  Did you mean: colorScheme="${suggestion}"?` : "";

      const solutions = [`Use one of the predefined colorScheme values`];
      if (suggestion) {
        solutions.unshift(`Use colorScheme="${suggestion}"`);
      }

      errors.push(
        errorMessageFormatter.formatError(
          {
            type: "invalid_color_scheme",
            message: `Component "${element.tagName}" has invalid colorScheme value`,
            position: element.start,
            found: `<${element.tagName}${tagSnippet}>`,
            problem: `colorScheme="${colorSchemeValue}" is not a valid value${suggestionText}`,
            solutions,
            note: "Rule: Use one of the predefined colorScheme values. Invalid values will cause components to not render properly.",
          },
          this.verbosity,
        ),
      );
    }
  }

  _extractAttributeContent(element) {
    if (element.attributes.length === 0) {
      return "";
    }

    const attrStrings = element.attributes.map((attr) => {
      return ` ${attr.name}=${attr.rawValue}`;
    });

    return attrStrings.join("");
  }
}

const componentValidator = new ComponentValidator();

// =============================================================================
// Module 10: Content Validator (content-validator.js)
// =============================================================================

class ContentValidator {
  validate(ast, originalContent, level = "standard", verbosity = "detailed") {
    const errors = [];
    const warnings = [];
    this.verbosity = verbosity;

    this._validateNode(ast, originalContent, level, errors, warnings);

    return { errors, warnings };
  }

  _validateNode(node, originalContent, level, errors, warnings) {
    if (node.type === "Text" && level === "strict") {
      this._validateTextNode(node, errors, warnings);
    }

    if (node.type === "Element" && node.attributes) {
      for (const attr of node.attributes) {
        this._validateAttributeContent(attr, originalContent, level, errors, warnings);
      }
    }

    if (node.children) {
      for (const child of node.children) {
        this._validateNode(child, originalContent, level, errors, warnings);
      }
    }

    if (node.attributes) {
      for (const attr of node.attributes) {
        if (attr.value && attr.value.nestedAst) {
          this._validateNode(attr.value.nestedAst, originalContent, level, errors, warnings);
        }
      }
    }
  }

  _validateTextNode(textNode, errors, warnings) {
    const content = textNode.content;

    const patterns = [
      { char: "&", entity: "&amp;", regex: /&(?![a-zA-Z]+;|#\d+;)/ },
      { char: "<", entity: "&lt;", regex: /<(?![A-Za-z/!])/ },
      { char: ">", entity: "&gt;", regex: /(?<![A-Za-z/])>(?!\s*<)/ },
    ];

    for (const { char, entity, regex } of patterns) {
      if (regex.test(content)) {
        warnings.push(
          `Unescaped special character '${char}' found in content at position ${textNode.start}. In strict XML/HTML mode, use ${entity} instead.`,
        );
      }
    }
  }

  _validateAttributeContent(attr, originalContent, level, errors, warnings) {
    if (!attr.value) return;

    if (level === "standard" || level === "strict") {
      if (attr.value.type === "ExpressionValue") {
        const content = attr.value.content.trim();

        if (!content.startsWith("<uu5json/>")) {
          const quotedStringMatch = /^(['"])([^'"{}]*)\1$/.exec(content);
          if (quotedStringMatch) {
            const quote = quotedStringMatch[1];
            const value = quotedStringMatch[2];

            errors.push(
              errorMessageFormatter.formatError(
                {
                  type: "unnecessary_jsx_expression",
                  message: `Unnecessary JSX expression for string literal in prop "${attr.name}"`,
                  position: attr.start,
                  solutions: [
                    `Use ${attr.name}=${quote}${value}${quote} instead of ${attr.name}={${quote}${value}${quote}}`,
                  ],
                },
                this.verbosity,
              ),
            );
          }
        }

        if (attr.value.content.trim().startsWith("{")) {
          errors.push(
            errorMessageFormatter.formatError(
              {
                type: "double_opening_braces",
                message: `Syntax error in prop "${attr.name}": Double opening braces detected`,
                position: attr.start,
                problem: "Did you mean to use a single brace for the JSX expression?",
              },
              this.verbosity,
            ),
          );
        }
      }
    }

    if (level === "strict" && attr.value.type === "StringValue") {
      this._checkUnsafePatterns(attr, warnings);
    }
  }

  _checkUnsafePatterns(attr, warnings) {
    const value = attr.value.value;

    if (/^on[a-z]+$/i.test(attr.name)) {
      warnings.push(
        `Inline event handler detected: "${attr.name}" at position ${attr.start}. Consider using React-style event handlers instead.`,
      );
    }

    if (attr.name === "href" && /javascript:/i.test(value)) {
      warnings.push(
        `Potentially unsafe "javascript:" protocol detected in href attribute at position ${attr.start}.`,
      );
    }

    if (/\beval\s*\(/.test(value)) {
      warnings.push(
        `Use of eval() detected at position ${attr.start}, which can be unsafe. Consider alternative approaches.`,
      );
    }
  }
}

const contentValidator = new ContentValidator();

// =============================================================================
// Module 11: Uu5 Validator Orchestrator (uu5-validator.js)
// =============================================================================

class Uu5Validator {
  validate(uu5String, availableBrickTags = null, options = {}) {
    const errors = [];
    const warnings = [];

    const level = options.level || "standard";
    const verbosity = options.verbosity || "detailed";

    if (!uu5String || typeof uu5String !== "string") {
      errors.push("uu5String must be a non-empty string");
      return { errors, warnings };
    }

    const parser = new Uu5Parser();
    const ast = parser.parse(uu5String);

    if (parser.errors && parser.errors.length > 0) {
      for (const error of parser.errors) {
        errors.push(this._formatParserError(error));
      }
    }

    const originalContent = uu5String.trim().startsWith("<uu5string/>")
      ? uu5String.trim().substring(12)
      : uu5String.trim();

    // 1. Structure Validation
    const structureResult = structureValidator.validate(ast, originalContent, verbosity);
    errors.push(...structureResult.errors);
    warnings.push(...structureResult.warnings);

    // 2. Attribute Validation
    const attributeResult = attributeValidator.validate(ast, originalContent, verbosity);
    errors.push(...attributeResult.errors);
    warnings.push(...attributeResult.warnings);

    // 3. JSON Validation
    const jsonResult = jsonValidator.validate(ast, originalContent, verbosity);
    errors.push(...jsonResult.errors);
    warnings.push(...jsonResult.warnings);

    // 4. Component Validation
    const componentResult = componentValidator.validate(ast, originalContent, availableBrickTags, verbosity);
    errors.push(...componentResult.errors);
    warnings.push(...componentResult.warnings);

    // 5. Content Validation
    const contentResult = contentValidator.validate(ast, originalContent, level, verbosity);
    errors.push(...contentResult.errors);
    warnings.push(...contentResult.warnings);

    return { errors, warnings };
  }

  _formatParserError(error) {
    switch (error.type) {
      case "unclosed_tag":
        return `Unclosed tag starting at position ${error.position}`;
      case "unclosed_comment":
        return `Unclosed HTML comment starting at position ${error.position}`;
      case "unclosed_expression":
        return `Unclosed JSX expression in attribute "${error.attribute}" at position ${error.position}`;
      case "unclosed_attribute":
        return `Unclosed attribute "${error.attribute}" at position ${error.position}`;
      default:
        return `Parse error at position ${error.position}`;
    }
  }
}

const internalUu5Validator = new Uu5Validator();

// =============================================================================
// Module 12: AiEccUu5Validator (ai-ecc-uu5-validator.js)
// =============================================================================

const DEFAULT_PATH = "$";
const UU5STRING_PREFIX = "<uu5string/>";

function _extractPosition(message) {
  if (!message || typeof message !== "string") return null;
  const match = /position\s+(\d+)/i.exec(message);
  return match ? Number(match[1]) : null;
}

function _toIssue(code, message) {
  const position = _extractPosition(message);
  return {
    code,
    message: String(message),
    path: DEFAULT_PATH,
    position,
  };
}

class AiEccUu5Validator {
  preprocess(uu5String) {
    if (!uu5String || uu5String === "") return UU5STRING_PREFIX;
    const trimmed = uu5String.trim();
    if (trimmed.startsWith(UU5STRING_PREFIX)) return trimmed;
    return UU5STRING_PREFIX + trimmed;
  }

  validate(uu5String, availableBrickTags = null, options = {}) {
    const normalizedBrickTags = _normalizeAvailableBrickTags(availableBrickTags);

    const { level, verbosity, ...restOptions } = options;
    const internalOptions = {
      level: level || "standard",
      verbosity: verbosity || "detailed",
      ...restOptions,
    };
    const result = internalUu5Validator.validate(uu5String, normalizedBrickTags, internalOptions);

    const errors = (result?.errors || []).map((msg) => _toIssue("uu5/validationError", msg));
    const warnings = (result?.warnings || []).map((msg) => _toIssue("uu5/validationWarning", msg));

    return { errors, warnings };
  }
}

function _normalizeAvailableBrickTags(availableBrickTags) {
  if (!availableBrickTags) return undefined;
  if (availableBrickTags instanceof Map) return availableBrickTags;
  if (Array.isArray(availableBrickTags)) {
    return new Map(availableBrickTags.map((tag) => [tag, {}]));
  }
  return undefined;
}


module.exports = { AiEccUu5Validator };
