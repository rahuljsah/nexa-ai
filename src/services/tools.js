/**
 * Built-in, safe client-side tools for OpenAI-compatible Function Calling / Tool Use.
 * Zero `eval` or `Function()` calls are used.
 */

export const CLIENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_current_datetime',
      description: 'Returns the user device current local date, time, timezone, and ISO timestamp.',
      parameters: {
        type: 'object',
        properties: {
          timezone: {
            type: 'string',
            description: 'Optional IANA timezone name (e.g. "UTC", "Asia/Kolkata", "America/New_York").',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'calculate',
      description: 'Safely evaluates a basic arithmetic expression containing numbers, +, -, *, /, %, ^, and parentheses.',
      parameters: {
        type: 'object',
        properties: {
          expression: {
            type: 'string',
            description: 'Arithmetic expression to evaluate, e.g. "(125 * 8) / 4 + 12".',
          },
        },
        required: ['expression'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'format_json',
      description: 'Validates and pretty-prints a JSON string.',
      parameters: {
        type: 'object',
        properties: {
          json: {
            type: 'string',
            description: 'Raw JSON string to validate and format.',
          },
        },
        required: ['json'],
      },
    },
  },
];

/**
 * Recursive-descent safe arithmetic parser (no eval / new Function).
 */
export function safeEvaluateMath(expr) {
  if (typeof expr !== 'string' || !expr.trim()) {
    throw new Error('Empty expression');
  }
  const tokens = expr.replace(/\s+/g, '').match(/\d+(?:\.\d+)?|[+\-*/()%^]/g);
  if (!tokens || tokens.join('') !== expr.replace(/\s+/g, '')) {
    throw new Error('Unsupported characters in expression');
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression() {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if ((op === '/' || op === '%') && right === 0) {
        throw new Error('Division by zero');
      }
      if (op === '*') left *= right;
      else if (op === '/') left /= right;
      else left %= right;
    }
    return left;
  }

  function parsePower() {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      return base ** exp;
    }
    return base;
  }

  function parseUnary() {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (tok === '(') {
      consume();
      const val = parseExpression();
      if (consume() !== ')') throw new Error('Mismatched parentheses');
      return val;
    }
    if (tok !== undefined && /^\d+(?:\.\d+)?$/.test(tok)) {
      consume();
      return Number(tok);
    }
    throw new Error('Invalid syntax');
  }

  const result = parseExpression();
  if (pos !== tokens.length || !Number.isFinite(result)) {
    throw new Error('Invalid expression result');
  }
  return result;
}

export function executeClientTool(name, rawArgs) {
  let args = {};
  if (typeof rawArgs === 'string' && rawArgs.trim()) {
    try {
      args = JSON.parse(rawArgs);
    } catch {
      return JSON.stringify({ error: 'Invalid JSON arguments provided to tool.' });
    }
  } else if (rawArgs && typeof rawArgs === 'object') {
    args = rawArgs;
  }

  try {
    if (name === 'get_current_datetime') {
      const now = new Date();
      const tz =
        typeof args.timezone === 'string' && args.timezone.trim()
          ? args.timezone.trim()
          : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const formatted = new Intl.DateTimeFormat('en-US', {
        dateStyle: 'full',
        timeStyle: 'long',
        timeZone: tz,
      }).format(now);
      return JSON.stringify({
        formatted,
        timezone: tz,
        iso: now.toISOString(),
      });
    }

    if (name === 'calculate') {
      const value = safeEvaluateMath(String(args.expression ?? ''));
      return JSON.stringify({ expression: args.expression, result: value });
    }

    if (name === 'format_json') {
      const parsed = JSON.parse(String(args.json ?? ''));
      return JSON.stringify({ valid: true, formatted: JSON.stringify(parsed, null, 2) });
    }

    return JSON.stringify({ error: `Unknown tool: ${name}` });
  } catch (err) {
    return JSON.stringify({ error: err?.message || 'Tool execution failed' });
  }
}
