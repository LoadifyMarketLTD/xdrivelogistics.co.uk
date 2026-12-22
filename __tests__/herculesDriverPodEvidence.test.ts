import { describe, expect, it, vi } from 'vitest';
import { createDriverPodEvidence } from '../app/components/workspace/hercules/original/adapters/driver-pod-evidence';

const capturedAt = '2026-12-22T22:48:00Z';
const photo = new Blob(['photo'], { type: 'image/png' });

describe('Hercules driver POD evidence adapter', () => {
  it('returns persisted photo metadata after XDrive provides a private storage reference', async () => {
    const ref = 'company/job/photos/photo.png';
    const upload = vi.fn().mockResolvedValue(ref);
    const evidence = createDriverPodEvidence(upload);

    await expect(evidence.put('photo', photo, capturedAt)).resolves.toEqual({
      kind: 'photo', ref, capturedAt, mimeType: 'image/png', bytes: photo.size, persisted: true,
    });
    expect(upload).toHaveBeenCalledOnce();
    expect(upload).toHaveBeenCalledWith(photo);
  });

  it('propagates failures and rejects blank storage references', async () => {
    const upload = vi.fn()
      .mockRejectedValueOnce(new Error('Job not found.'))
      .mockResolvedValueOnce(' ');
    const evidence = createDriverPodEvidence(upload);

    await expect(evidence.put('photo', photo, capturedAt)).rejects.toThrow('Job not found.');
    await expect(evidence.put('photo', photo, capturedAt)).rejects.toThrow('Upload could not be verified.');
  });

  it('keeps signature writes in POD finalization', async () => {
    const upload = vi.fn();
    const evidence = createDriverPodEvidence(upload);

    await expect(evidence.put('signature', photo, capturedAt)).rejects.toThrow('POD finalization');
    expect(upload).not.toHaveBeenCalled();
  });
});
