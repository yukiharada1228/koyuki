import * as v from 'valibot';
import { schemaParser } from 'koyuki';

// The application chooses its schema library; Koyuki accepts Standard Schema.
export const parseAmount = schemaParser(v.pipe(v.number(), v.integer(), v.minValue(1)));
