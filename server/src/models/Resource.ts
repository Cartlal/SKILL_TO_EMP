import { Schema, model, type InferSchemaType } from 'mongoose';

/** A free learning resource from the kit. `teachesUpToLevel` decides whether it can close a gap. */
const resourceSchema = new Schema(
  {
    _id: { type: String, required: true },
    title: { type: String, required: true },
    skillId: { type: String, required: true, ref: 'Skill' },
    teachesUpToLevel: { type: Number, required: true, min: 0, max: 4 },
    type: { type: String, required: true },
    minutes: { type: Number, required: true },
    lang: { type: String, required: true },
    dataUse: { type: String, enum: ['low', 'medium'], required: true },
    cost: { type: String, required: true },
    url: { type: String }
  },
  { versionKey: false }
);

resourceSchema.index({ skillId: 1, teachesUpToLevel: 1 });

export type ResourceDoc = InferSchemaType<typeof resourceSchema>;
export const Resource = model('Resource', resourceSchema);
