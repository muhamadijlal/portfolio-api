import { LIMITS } from './limits.js';
import { bool, boolDefault, line, multiline, strictObject } from './common.js';

const P = LIMITS.principle;
export function principleSchema({ requireActive }) {
  return strictObject({
    title: line(P.title),
    body: multiline(P.body),
    isActive: requireActive ? bool : boolDefault(false),
  });
}
export const principleCreateSchema = principleSchema({ requireActive: false });
export const principleUpdateSchema = principleSchema({ requireActive: true });
