import type { EvidenceStore } from '../domain/ports';

export function createDriverPodEvidence(uploadPhoto: (file: Blob) => Promise<string>): Pick<EvidenceStore, 'put'> {
  return {
    async put(kind, file, capturedAt) {
      if (kind !== 'photo') throw new Error('Signatures must be saved through POD finalization.');
      const ref = await uploadPhoto(file);
      if (!ref.trim()) throw new Error('Upload could not be verified.');
      return { kind, ref, capturedAt, mimeType: file.type, bytes: file.size, persisted: true };
    },
  };
}
