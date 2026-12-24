import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';
import { Case } from '../../cases/schemas/case.schema.js';
import { User } from '../../users/schemas/user.schema.js';
import { FEEDBACKS, type Feedback } from '../assistant.types.js';

const ObjectId = MongooseSchema.Types.ObjectId;

/**
 * A cited source. The passage's text is not copied here: it is read from the search chunks, so a
 * deleted document's text doesn't stay in old conversations' sources.
 */
@Schema({ _id: false })
export class ChatSource {
  @Prop({ required: true })
  number: number;

  @Prop({ required: true, type: ObjectId })
  document: Types.ObjectId;

  @Prop({ required: true })
  chunkIndex: number;

  // The title when the answer was written, shown only once the document is deleted.
  @Prop({ required: true })
  title: string;
}
const ChatSourceSchema = SchemaFactory.createForClass(ChatSource);

/** A question and its answer, always saved together: a failed answer leaves nothing behind. */
@Schema({ timestamps: false })
export class ChatExchange {
  @Prop({ required: true })
  question: string;

  @Prop({ required: true })
  answer: string;

  // The sources the answer cites.
  @Prop({ type: [ChatSourceSchema], default: [] })
  sources: ChatSource[];

  // The cases of EVERY passage the AI read, cited or not: the answer is hidden from a user who
  // loses access to one of them (the AI sometimes uses a passage without citing it).
  @Prop({ type: [{ type: ObjectId }], default: [] })
  cases: Types.ObjectId[];

  @Prop({ enum: FEEDBACKS, type: String })
  feedback?: Feedback;

  @Prop({ required: true })
  askedAt: Date;
}
const ChatExchangeSchema = SchemaFactory.createForClass(ChatExchange);

/** A conversation with the AI assistant. Private: only `user` can see it, not even an admin. */
@Schema({ timestamps: true })
export class ChatConversation {
  @Prop({ required: true, type: ObjectId, ref: User.name })
  user: Types.ObjectId;

  // The first question, shortened.
  @Prop({ required: true })
  title: string;

  // Limits the conversation to one case. Chosen with the first question, never changed.
  @Prop({ type: ObjectId, ref: Case.name })
  caseFilter?: Types.ObjectId;

  @Prop({ type: [ChatExchangeSchema], default: [] })
  exchanges: (ChatExchange & { _id: Types.ObjectId })[];

  createdAt: Date;
  updatedAt: Date;
}

export type ChatConversationDocument = HydratedDocument<ChatConversation>;
export const ChatConversationSchema = SchemaFactory.createForClass(ChatConversation);
ChatConversationSchema.index({ user: 1, updatedAt: -1 });
