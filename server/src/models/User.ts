import { Schema, model, type InferSchemaType } from 'mongoose';
import { USER_ROLES } from 'shared';

/** A sign-in account. Learners link to their Learner profile; other roles have none. */
const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select: false keeps the hash out of every query unless a caller asks for it by name.
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, required: true },
    displayName: { type: String, required: true },
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', default: null },
    lastLoginAt: { type: Date },
    /** Notification choices for staff accounts. */
    prefs: { type: Schema.Types.Mixed, default: undefined }
  },
  { versionKey: false, timestamps: true }
);

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = model('User', userSchema);
