export function generateVerificationSignals(file, evidenceType) {
  const mimeType = file.mimetype || '';
  const size = file.size || file.buffer?.length || 0;
  const typeRisk = mimeType.includes('image') ? 0.18 : mimeType.includes('video') ? 0.24 : 0.12;
  const sizeRisk = size > 15 * 1024 * 1024 ? 0.35 : size > 5 * 1024 * 1024 ? 0.22 : 0.08;

  return [
    {
      detector_name: 'semester1_mock_detector',
      signal_type: 'file_advisory',
      score: Number(Math.min(1, typeRisk + sizeRisk).toFixed(3)),
      raw_payload: {
        evidence_type: evidenceType,
        mime_type: mimeType,
        byte_size: size,
        advisory_only: true,
      },
    },
  ];
}
