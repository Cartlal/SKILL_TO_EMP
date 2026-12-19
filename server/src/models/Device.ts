import { Schema, model, type InferSchemaType } from 'mongoose';

/** A desktop app install a learner has registered. Only the public key is stored. */
const deviceSchema = new Schema(
  {
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    deviceId: { type: String, required: true, unique: true },
    publicKey: { type: String, required: true }
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
);
deviceSchema.index({ learnerId: 1 });

export type DeviceDoc = InferSchemaType<typeof deviceSchema>;
export const Device = model('Device', deviceSchema);
