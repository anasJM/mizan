import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
import { ROLES, type Role } from '../users.types.js';

// @Schema/@Prop describe the MongoDB document; SchemaFactory turns the class into a Mongoose schema.
@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  // Never loaded unless a query asks for it with .select('+passwordHash').
  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({ required: true, enum: ROLES, type: String })
  role: Role;

  @Prop({ default: true })
  isActive: boolean;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
