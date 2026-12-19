import { Schema, model, type InferSchemaType } from 'mongoose';

/** A job role from the kit (J01 to J08) with the minimum level required for each skill. */
const roleSchema = new Schema(
  {
    _id: { type: String, required: true },
    title: { type: String, required: true },
    jdText: { type: String, required: true },
    openPosts: { type: Number, default: 3 },
    required: [
      {
        _id: false,
        skillId: { type: String, required: true, ref: 'Skill' },
        minLevel: { type: Number, required: true, min: 0, max: 4 },
        weight: { type: Number, default: 1 }
      }
    ]
  },
  { versionKey: false }
);

export type RoleDoc = InferSchemaType<typeof roleSchema>;
export const Role = model('Role', roleSchema);
