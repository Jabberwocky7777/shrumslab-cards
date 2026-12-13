// How the visual editors change a config. Every function returns a new object, keeps the keys it
// does not know, and leaves out options that are empty or at their default.

type Obj = Record<string, any>;

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Obj, b as Obj];
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => k in y && deepEqual(x[k], y[k]));
}

const isEmpty = (v: unknown): boolean =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as object).length);

/** Sets one option, or removes it when the value is empty or the default. */
export function setKey<T extends Obj>(data: T, key: string, value: unknown, fallback?: unknown): T {
  if (isEmpty(value) || (fallback !== undefined && deepEqual(value, fallback))) {
    const { [key]: _gone, ...rest } = data;
    return rest as T;
  }
  return { ...data, [key]: value };
}

export const addItem = <T>(list: T[] | undefined, item: T): T[] => [...(list ?? []), item];
export const removeItem = <T>(list: T[], index: number): T[] => list.filter((_x, i) => i !== index);
export const replaceItem = <T>(list: T[], index: number, item: T): T[] => list.map((x, i) => (i === index ? item : x));
export function moveItem<T>(list: T[], index: number, by: number): T[] {
  const to = index + by;
  if (to < 0 || to >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(to, 0, item);
  return copy;
}

/** One control of an ha-form, and how it reads and writes the config. */
export interface FormField {
  name: string;
  selector: Obj;
  default?: unknown;
  /** Other fields this one looks at. */
  context?: Record<string, string>;
  required?: boolean;
  /** Which label to use, when it is not the one of `name`. */
  label?: string;
  get?: (data: Obj) => unknown;
  set?: (data: Obj, value: any) => Obj;
}

export const readField = (field: FormField, data: Obj): unknown =>
  (field.get ? field.get(data) : data[field.name]) ?? field.default;

/** Applies what the user changed in a form, and nothing else. */
export function applyForm(fields: FormField[], data: Obj, value: Obj): Obj {
  let next = data;
  for (const field of fields) {
    if (deepEqual(value[field.name], readField(field, data))) continue;
    next = field.set ? field.set(next, value[field.name]) : setKey(next, field.name, value[field.name], field.default);
  }
  return next;
}

/* ---------- fields that stand for something else in the config ---------- */

/** An action, with "ask first" next to it: Home Assistant's own action picker has no such option. */
export function actionFields(key: string): (data: Obj) => FormField[] {
  return (data) => {
    const action = data[key];
    const fields: FormField[] = [{ name: key, selector: { ui_action: {} } }];
    if (!action?.action || ['none', 'more-info'].includes(action.action)) return fields;
    const change = (d: Obj, confirmation: unknown) => ({ ...d, [key]: setKey(d[key], 'confirmation', confirmation, false) });
    fields.push({
      name: `${key}__confirm`, label: 'confirm', selector: { boolean: {} },
      get: (d) => Boolean(d[key]?.confirmation),
      set: (d, on) => change(d, on ? d[key].confirmation || true : undefined),
    });
    if (action.confirmation) fields.push(confirmText(`${key}__text`, (d) => d[key]?.confirmation, change));
    return fields;
  };
}

/** An action that asks first on its own: the switch next to it turns that off. */
export const askedActionFields = (key: string, flag: string) => (data: Obj): FormField[] => [
  { name: key, selector: { ui_action: {} } },
  ...(data[key]?.action ? [{ name: flag, label: 'asks_first', selector: { boolean: {} }, default: true }] : []),
];

function confirmText(name: string, read: (d: Obj) => any, write: (d: Obj, confirmation: unknown) => Obj): FormField {
  return {
    name, label: 'confirm_text', selector: { text: {} },
    get: (d) => read(d)?.text,
    set: (d, text) => {
      const old = read(d);
      const rest = setKey(typeof old === 'object' ? old : {}, 'text', text);
      return write(d, Object.keys(rest).length ? rest : true);
    },
  };
}

/** A card-level `confirmation`, which may also hold a text. */
export const confirmationFields = (data: Obj): FormField[] => {
  const write = (d: Obj, v: unknown) => setKey(d, 'confirmation', v, false);
  return [
    { name: 'confirmation__on', label: 'confirm', selector: { boolean: {} }, get: (d) => Boolean(d.confirmation), set: (d, on) => write(d, on ? d.confirmation || true : undefined) },
    ...(data.confirmation ? [confirmText('confirmation__text', (d) => d.confirmation, write)] : []),
  ];
};

/** A colour: a switch, then the picker. A colour written by hand in YAML stays a text. */
export function colorFields(key: string, fallback: number[]): (data: Obj) => FormField[] {
  return (data) => [
    { name: `${key}__on`, label: `${key}__on`, selector: { boolean: {} }, get: (d) => d[key] !== undefined, set: (d, on) => setKey(d, key, on ? d[key] ?? fallback : undefined) },
    ...(data[key] === undefined ? [] : [{ name: key, selector: typeof data[key] === 'string' ? { text: {} } : { color_rgb: {} } }]),
  ];
}

/** One option of several values: picked from a list when the config has a list, else typed. */
export const valueField = (name: string) => (data: Obj): FormField[] => [{
  name,
  selector: Array.isArray(data[name]) ? { select: { multiple: true, custom_value: true, options: data[name].map(String) } } : { text: {} },
  ...(Array.isArray(data[name]) ? {} : { get: (d: Obj) => (d[name] === undefined ? undefined : String(d[name])) }),
}];

/* ---------- conditions ---------- */

export interface ConditionRows { mode: 'all' | 'any'; rows: Obj[]; rest: Obj }

/** A condition as rows with one "all / any" choice, however it was written. */
export function toRows(when: unknown): ConditionRows {
  if (!when) return { mode: 'all', rows: [], rest: {} };
  if (Array.isArray(when)) return { mode: 'all', rows: when, rest: {} };
  const { any, all, ...rest } = when as Obj;
  if (any && all) return { mode: 'all', rows: [when as Obj], rest: {} }; // too clever for rows: one row, as YAML
  if (any || all) return { mode: any ? 'any' : 'all', rows: any ?? all, rest };
  return { mode: 'all', rows: [when as Obj], rest: {} };
}

export function fromRows({ mode, rows, rest }: ConditionRows): unknown {
  if (!rows.length) return undefined;
  if (rows.length === 1 && mode === 'all' && !Object.keys(rest).length) return rows[0];
  return { ...rest, [mode]: rows };
}

export const isNested = (row: Obj): boolean => Boolean(row.any || row.all);
