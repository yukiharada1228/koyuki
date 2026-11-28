import type { StandardSchemaV1 } from '@standard-schema/spec';
import { ok, err, type Result } from './result.js';
export interface SchemaValidationError {
  readonly kind: 'SchemaValidationFailed';
  readonly issues: readonly StandardSchemaV1.Issue[];
}
/** Boundary validation, including transformed output and asynchronous schemas.
 * Schema exceptions/rejections are defects and intentionally escape unchanged.
 */
export function schemaParser<S extends StandardSchemaV1>(schema: S) {
  return async (input: unknown): Promise<Result<StandardSchemaV1.InferOutput<S>, SchemaValidationError>> => {
    const result = await schema['~standard'].validate(input);
    return result.issues
      ? err({ kind: 'SchemaValidationFailed', issues: result.issues })
      : ok(result.value);
  };
}
