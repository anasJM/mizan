import type { Model, PipelineStage, QueryFilter, Types } from 'mongoose';

/** `?sort=title` (ascending) or `?sort=-title` (descending). */
export type Sort<Field extends string> = Field | `-${Field}`;

/** How to sort on one field. `stages` compute what `keys` need when the document doesn't store it. */
export type SortRule = {
  stages?: PipelineStage.FacetPipelineStage[];
  keys: (direction: 1 | -1) => Record<string, 1 | -1>;
};

/** Every value `?sort=` may take, for `@IsIn`: a field that isn't listed is a 400. */
export function sortValues<Field extends string>(fields: readonly Field[]): Sort<Field>[] {
  return fields.flatMap((field): Sort<Field>[] => [field, `-${field}`]);
}

export function parseSort<Field extends string>(
  sort: Sort<Field>,
  fields: readonly Field[],
): { field: Field; direction: 1 | -1 } {
  const descending = sort.startsWith('-');
  const field = fields.find((candidate) => candidate === (descending ? sort.slice(1) : sort));
  if (!field) throw new Error(`Unknown sort: ${sort}`);
  return { field, direction: descending ? -1 : 1 };
}

/**
 * The ids of one page of `filter`, sorted. French alphabetical order: "Élan" next to "Elan", capitals
 * mixed with small letters, Arabic after.
 */
export async function sortedPageIds<T>(
  model: Model<T>,
  filter: QueryFilter<T>,
  { stages = [], keys }: SortRule,
  { direction, page, limit }: { direction: 1 | -1; page: number; limit: number },
): Promise<Types.ObjectId[]> {
  // An aggregation doesn't turn "64f…" into an ObjectId as `find()` does: use what `find()` would send.
  const castFilter = model.find(filter).cast(model) as QueryFilter<T>;
  const rows = await model
    .aggregate<{ _id: Types.ObjectId }>([
      { $match: castFilter },
      ...stages,
      // _id last: two equal values always come in the same order, so no row repeats on two pages.
      { $sort: { ...keys(direction), _id: -1 } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      { $project: { _id: 1 } },
    ])
    .collation({ locale: 'fr' });
  return rows.map(({ _id }) => _id);
}

/** `find({ _id: { $in } })` gives any order: back to the order of `ids`. */
export function inOrderOf<T extends { _id: Types.ObjectId }>(ids: Types.ObjectId[], found: T[]): T[] {
  const byId = new Map(found.map((item) => [item._id.toString(), item]));
  return ids.flatMap((id) => byId.get(id.toString()) ?? []);
}
