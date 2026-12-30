'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { StatusPill } from './StatusPill';
import { calculateDistanceMeters, formatDistance } from '@/lib/geo';

interface FaceDetectorLike {
  detect: (source: HTMLVideoElement | HTMLCanvasElement) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
}

declare global {
  interface Window {
    FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => FaceDetectorLike;
  }
}

export interface AttendanceSessionTarget {
  id: string;
  title: string;
  require_face: number;
  require_location: number;
  target_lat: number | null;
  target_lng: number | null;
  radius_meters: number;
}

interface AttendanceCheckinModalProps {
  session: AttendanceSessionTarget | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

interface GeoReading {
  lat: number;
  lng: number;
  accuracy: number;
  distance: number | null;
  inRange: boolean;
}

export function AttendanceCheckinModal({
  session,
  onClose,
  onSuccess,
}: AttendanceCheckinModalProps) {
  const open = Boolean(session);
  const needFace = session?.require_face === 1;
  const needLoc = session?.require_location === 1;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectTimerRef = useRef<number | null>(null);

  const [cameraState, setCameraState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [cameraError, setCameraError] = useState('');
  const [faceDetected, setFaceDetected] = useState(false);
  const [faceEngine, setFaceEngine] = useState<'native' | 'canvas'>('canvas');
  const [faceStatusText, setFaceStatusText] = useState('Posisikan wajah di dalam bingkai oval.');
  const [capturedPhoto, setCapturedPhoto] = useState<string>('');

  const [geoState, setGeoState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [geoError, setGeoError] = useState('');
  const [geo, setGeo] = useState<GeoReading | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const stopCamera = useCallback(() => {
    if (detectTimerRef.current !== null) {
      window.clearInterval(detectTimerRef.current);
      detectTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const analyzeCanvasFallback = useCallback((video: HTMLVideoElement): { ok: boolean; reason: string } => {
    const tmp = document.createElement('canvas');
    tmp.width = 64;
    tmp.height = 48;
    const ctx = tmp.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { ok: false, reason: 'Canvas tidak tersedia.' };
    ctx.drawImage(video, 0, 0, tmp.width, tmp.height);
    const { data } = ctx.getImageData(16, 8, 32, 32);
    let sumLum = 0;
    let sumSq = 0;
    const count = 32 * 32;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      sumLum += lum;
      sumSq += lum * lum;
    }
    const mean = sumLum / count;
    const variance = Math.max(0, sumSq / count - mean * mean);
    const std = Math.sqrt(variance);
    if (mean < 28) return { ok: false, reason: 'Kamera terlalu gelap atau tertutup. Tambah pencahayaan.' };
    if (std < 10) return { ok: false, reason: 'Gambar terlalu polos. Arahkan wajah dengan jelas ke kamera.' };
    return { ok: true, reason: 'Wajah/pencahayaan siap diambil (mode kompatibilitas).' };
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError('');
    setCapturedPhoto('');
    setFaceDetected(false);
    setCameraState('loading');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('error');
      setCameraError('Browser ini tidak mendukung akses kamera atau memerlukan koneksi HTTPS.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState('ready');

      const hasNative = typeof window.FaceDetector === 'function';
      const detector = hasNative ? new window.FaceDetector!({ fastMode: true, maxDetectedFaces: 1 }) : null;
      setFaceEngine(hasNative ? 'native' : 'canvas');

      detectTimerRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;
        if (detector) {
          try {
            const faces = await detector.detect(video);
            if (faces.length > 0) {
              setFaceDetected(true);
              setFaceStatusText('Wajah terdeteksi! Klik "Ambil Foto Wajah".');
            } else {
              setFaceDetected(false);
              setFaceStatusText('Arahkan wajah ke tengah bingkai oval.');
            }
            return;
          } catch {
            // Fallback to canvas check if native detector fails at runtime
          }
        }
        const check = analyzeCanvasFallback(video);
        setFaceDetected(check.ok);
        setFaceStatusText(check.reason);
      }, 650);
    } catch {
      setCameraState('error');
      setCameraError('Izin kamera ditolak atau perangkat kamera tidak ditemukan. Izinkan akses kamera di browser Anda.');
    }
  }, [analyzeCanvasFallback, stopCamera]);

  const fetchLocation = useCallback(() => {
    setGeoError('');
    setGeoState('loading');
    if (!navigator.geolocation) {
      setGeoState('error');
      setGeoError('Browser tidak mendukung geolokasi GPS.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy);
        let distance: number | null = null;
        let inRange = true;
        if (session && session.target_lat !== null && session.target_lng !== null) {
          distance = calculateDistanceMeters(lat, lng, session.target_lat, session.target_lng);
          inRange = distance <= (session.radius_meters || 150);
        }
        setGeo({ lat, lng, accuracy, distance, inRange });
        setGeoState('ready');
      },
      (err) => {
        setGeoState('error');
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Izin lokasi ditolak. Aktifkan izin GPS/Lokasi di browser lalu klik muat ulang.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoError('Sinyal lokasi tidak tersedia. Pastikan GPS perangkat aktif.');
        } else {
          setGeoError('Waktu pencarian lokasi habis. Silakan coba lagi.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, [session]);

  useEffect(() => {
    if (!open || !session) {
      stopCamera();
      return;
    }
    setSubmitError('');
    setCapturedPhoto('');
    setFaceDetected(false);
    setGeo(null);
    if (session.require_face === 1) {
      void startCamera();
    } else {
      setCameraState('idle');
    }
    if (session.require_location === 1) {
      fetchLocation();
    } else {
      setGeoState('idle');
    }
    return () => {
      stopCamera();
    };
  }, [open, session, startCamera, fetchLocation, stopCamera]);

  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Mirror horizontally so preview & snapshot feel natural
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    ctx.restore();
    const dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    setCapturedPhoto(dataUrl);
    stopCamera();
  };

  const handleSubmit = async () => {
    if (!session) return;
    setSubmitError('');

    if (needFace && (!capturedPhoto || !faceDetected)) {
      setSubmitError('Ambil foto wajah terlebih dahulu dengan wajah terdeteksi.');
      return;
    }
    if (needLoc && !geo) {
      setSubmitError('Tunggu hingga lokasi GPS berhasil diperoleh.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/attendance/${session.id}/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: geo?.lat ?? null,
          longitude: geo?.lng ?? null,
          accuracy_meters: geo?.accuracy ?? null,
          face_detected: Boolean(faceDetected),
          face_photo_data: capturedPhoto || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'Presensi gagal dicatat.');
        return;
      }
      stopCamera();
      onSuccess('Presensi wajah & lokasi berhasil diverifikasi!');
      onClose();
    } catch {
      setSubmitError('Gagal terhubung ke server. Periksa koneksi internet Anda.');
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit =
    !submitting &&
    (!needFace || (Boolean(capturedPhoto) && faceDetected)) &&
    (!needLoc || (Boolean(geo) && geo!.inRange));

  return (
    <ModalDialog
      open={open}
      title={`Presensi Otomatis: ${session?.title || ''}`}
      onClose={() => {
        stopCamera();
        onClose();
      }}
    >
      <div className="dialog-body stack-sm">
        <div className="row-wrap" style={{ gap: '0.45rem' }}>
          {needFace ? <StatusPill label="Wajib Verifikasi Wajah" tone="blue" /> : null}
          {needLoc ? <StatusPill label={`Wajib GPS ≤ ${session?.radius_meters || 150} m`} tone="teal" /> : null}
        </div>

        {/* Face Camera Section */}
        {needFace ? (
          <div className="card-subtle stack-xs">
            <div className="between">
              <strong className="row text-sm" style={{ gap: '0.4rem' }}>
                <Camera size={16} color="var(--accent-teal)" aria-hidden="true" />
                <span>1. Verifikasi Wajah</span>
              </strong>
              {capturedPhoto ? (
                <StatusPill label="Foto Siap" tone="teal" />
              ) : faceDetected ? (
                <StatusPill label={faceEngine === 'native' ? 'Wajah Terdeteksi' : 'Siap Ambil Foto'} tone="teal" />
              ) : (
                <StatusPill label="Mencari Wajah..." tone="amber" />
              )}
            </div>

            <div
              style={{
                position: 'relative',
                inlineSize: '100%',
                aspectRatio: '4 / 3',
                borderRadius: '0.75rem',
                overflow: 'hidden',
                background: '#0C1B33',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {capturedPhoto ? (
                <img
                  src={capturedPhoto}
                  alt="Pratinjau foto verifikasi wajah"
                  style={{ inlineSize: '100%', blockSize: '100%', objectFit: 'cover' }}
                />
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{
                      inlineSize: '100%',
                      blockSize: '100%',
                      objectFit: 'cover',
                      transform: 'scaleX(-1)',
                      display: cameraState === 'ready' ? 'block' : 'none',
                    }}
                  />
                  {cameraState === 'ready' ? (
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        inlineSize: '50%',
                        blockSize: '74%',
                        borderRadius: '50%',
                        border: `2.5px dashed ${faceDetected ? '#34D399' : '#7DD3FC'}`,
                        boxShadow: '0 0 0 999px rgba(12, 27, 51, 0.36)',
                        pointerEvents: 'none',
                      }}
                    />
                  ) : null}
                  {cameraState === 'loading' ? (
                    <div className="row text-sm" style={{ color: '#E2E8F0', gap: '0.5rem' }}>
                      <Loader2 size={18} className="spin" aria-hidden="true" />
                      <span>Mengaktifkan kamera...</span>
                    </div>
                  ) : null}
                  {cameraState === 'error' ? (
                    <div className="stack-xs" style={{ color: '#FCA5A5', padding: '1rem', textAlign: 'center', alignItems: 'center' }}>
                      <AlertTriangle size={22} aria-hidden="true" />
                      <span className="text-xs">{cameraError}</span>
                    </div>
                  ) : null}
                </>
              )}
            </div>

            <canvas ref={canvasRef} style={{ display: 'none' }} />

            <div className="between" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
              <span className="text-xs muted">
                {capturedPhoto ? 'Foto wajah berhasil diambil dan dikompresi untuk bukti guru.' : faceStatusText}
              </span>
              {capturedPhoto ? (
                <button type="button" className="btn btn-soft btn-sm" onClick={() => void startCamera()}>
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>Ulangi Foto</span>
                </button>
              ) : cameraState === 'ready' ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!faceDetected}
                  onClick={capturePhoto}
                >
                  <Camera size={13} aria-hidden="true" />
                  <span>Ambil Foto Wajah</span>
                </button>
              ) : cameraState === 'error' ? (
                <button type="button" className="btn btn-soft btn-sm" onClick={() => void startCamera()}>
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>Coba Lagi</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* GPS Location Section */}
        {needLoc ? (
          <div className="card-subtle stack-xs">
            <div className="between">
              <strong className="row text-sm" style={{ gap: '0.4rem' }}>
                <MapPin size={16} color="var(--accent-teal)" aria-hidden="true" />
                <span>{needFace ? '2. Verifikasi Lokasi (GPS)' : '1. Verifikasi Lokasi (GPS)'}</span>
              </strong>
              {geoState === 'ready' && geo ? (
                <StatusPill
                  label={geo.inRange ? 'Dalam Radius' : 'Di Luar Radius'}
                  tone={geo.inRange ? 'teal' : 'rust'}
                />
              ) : geoState === 'loading' ? (
                <StatusPill label="Mencari GPS..." tone="amber" />
              ) : geoState === 'error' ? (
                <StatusPill label="Gagal GPS" tone="rust" />
              ) : null}
            </div>

            {geoState === 'ready' && geo ? (
              <div className="text-xs secondary stack-xs">
                <div className="between">
                  <span>Jarak dari titik sekolah</span>
                  <strong className="mono">
                    {formatDistance(geo.distance)} / {session?.radius_meters || 150} m
                  </strong>
                </div>
                <div className="between">
                  <span>Akurasi GPS</span>
                  <span className="mono">±{geo.accuracy} m</span>
                </div>
                {!geo.inRange ? (
                  <p style={{ color: 'var(--accent-rust)', margin: 0 }}>
                    Anda berada di luar area presensi. Mendekatlah ke lokasi sekolah lalu perbarui GPS.
                  </p>
                ) : null}
              </div>
            ) : geoState === 'error' ? (
              <p className="text-xs" style={{ color: 'var(--accent-rust)', margin: 0 }}>{geoError}</p>
            ) : (
              <p className="text-xs muted" style={{ margin: 0 }}>
                Meminta koordinat GPS perangkat untuk memeriksa jarak ke sekolah...
              </p>
            )}

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={fetchLocation}
                disabled={geoState === 'loading'}
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span>Perbarui Lokasi</span>
              </button>
            </div>
          </div>
        ) : null}

        {submitError ? (
          <div className="alert alert-rust text-sm">
            <span>{submitError}</span>
          </div>
        ) : null}

        <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => {
              stopCamera();
              onClose();
            }}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSubmit}
            onClick={() => void handleSubmit()}
          >
            {submitting ? (
              <>
                <Loader2 size={14} className="spin" aria-hidden="true" />
                <span>Memverifikasi...</span>
              </>
            ) : (
              <>
                {needFace || needLoc ? <ShieldCheck size={14} aria-hidden="true" /> : <CheckCircle2 size={14} aria-hidden="true" />}
                <span>Kirim Presensi</span>
              </>
            )}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
