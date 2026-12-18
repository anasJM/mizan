import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * A named sequence (`counters` collection), e.g. `{ _id: 'case-2026', seq: 12 }`.
 * Incremented atomically with $inc, so two cases created at once never get the same number.
 */
@Schema({ versionKey: false })
export class Counter {
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ required: true, default: 0 })
  seq: number;
}

export const CounterSchema = SchemaFactory.createForClass(Counter);
