import React, { useState, useRef, useCallback, useEffect } from 'react';
import CameraIcon from './icons/CameraIcon';
import UploadIcon from './icons/UploadIcon';
import ArrowLeftIcon from './icons/ArrowLeftIcon';
import SpinnerIcon from './icons/SpinnerIcon';
import { normaliseFile, normaliseVideoFrame, type NormalisedImage } from '../lib/image';

interface ImageCaptureProps {
  onCapture: (image: NormalisedImage) => void;
  onEditProfile: () => void;
}

const ImageCapture: React.FC<ImageCaptureProps> = ({ onCapture, onEditProfile }) => {
  const [useCamera, setUseCamera] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // The <video> element only exists while `useCamera` is true, so the stream
  // cannot be attached inside startCamera — the ref is still null at that point,
  // which left the preview permanently black on the first attempt. Attaching
  // here runs after the element has mounted.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream) return;

    video.srcObject = stream;
    // autoPlay alone is unreliable for media streams across browsers.
    video.play().catch(err => {
      console.error('Video play failed:', err);
      setError('The camera preview could not start. Try reloading the page.');
    });
  }, [stream]);

  // Release the camera when the component unmounts, otherwise the hardware
  // stays active (and the indicator light stays on) after navigating away.
  useEffect(() => {
    return () => {
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [stream]);

  const startCamera = useCallback(async () => {
    setError(null);
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      setStream(mediaStream);
      setUseCamera(true);
    } catch (err) {
      console.error('Error accessing camera:', err);
      setError(
        "Could not access the camera. Check that you've granted permission and that the page is served over HTTPS."
      );
    }
  }, []);

  const stopCamera = useCallback(() => {
    setStream(current => {
      current?.getTracks().forEach(track => track.stop());
      return null;
    });
    setUseCamera(false);
  }, []);

  const handleTakePhoto = () => {
    if (!videoRef.current) return;
    try {
      const image = normaliseVideoFrame(videoRef.current);
      stopCamera();
      onCapture(image);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not capture the photo.');
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setPreparing(true);
    try {
      // Re-encodes to JPEG at a sensible size, so HEIC photos straight off an
      // iPhone work and multi-megabyte uploads are avoided.
      onCapture(await normaliseFile(file));
    } catch (err) {
      console.error('Error reading image file:', err);
      setError(err instanceof Error ? err.message : 'Could not read that image.');
    } finally {
      setPreparing(false);
      // Allow the same file to be re-selected after an error.
      event.target.value = '';
    }
  };

  return (
    <div className="bg-dark-card border border-dark-border rounded-lg p-6 sm:p-8 w-full animate-fade-in">
      <button onClick={onEditProfile} className="flex items-center gap-2 text-sm text-brand-primary hover:underline mb-4">
        <ArrowLeftIcon className="w-4 h-4" />
        Edit Profile
      </button>

      {error && (
        <div className="bg-red-900/50 border border-red-700 text-red-200 px-4 py-3 rounded-lg mb-4" role="alert">
          {error}
        </div>
      )}

      {useCamera ? (
        <div className="flex flex-col items-center">
          <div className="relative w-full max-w-md bg-gray-900 rounded-lg overflow-hidden border border-dark-border">
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-auto" />
            <canvas ref={canvasRef} className="hidden" />
          </div>
          <div className="flex gap-4 mt-4 w-full max-w-md">
            <button
              onClick={handleTakePhoto}
              className="flex-grow bg-brand-primary hover:bg-brand-primary/90 text-white font-bold py-3 px-6 rounded-md transition"
            >
              Scan
            </button>
            <button
              onClick={stopCamera}
              className="flex-grow bg-gray-600 hover:bg-gray-500 text-white font-bold py-3 px-6 rounded-md transition"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col md:flex-row gap-6">
          <button
            onClick={startCamera}
            className="flex-1 flex flex-col items-center justify-center p-8 bg-gray-800 hover:bg-gray-700 border-2 border-dashed border-dark-border rounded-lg transition-all"
          >
            <CameraIcon className="w-12 h-12 text-dark-text-secondary mb-3" />
            <span className="text-lg font-semibold">Use Camera</span>
            <span className="text-sm text-dark-text-secondary">Scan a business card or sign</span>
          </button>

          <div className="relative flex-1 flex flex-col items-center justify-center p-8 bg-gray-800 hover:bg-gray-700 border-2 border-dashed border-dark-border rounded-lg transition-all">
            {preparing ? (
              <>
                <SpinnerIcon className="animate-spin w-12 h-12 text-dark-text-secondary mb-3" />
                <span className="text-lg font-semibold">Preparing image…</span>
              </>
            ) : (
              <>
                <UploadIcon className="w-12 h-12 text-dark-text-secondary mb-3" />
                <span className="text-lg font-semibold">Upload Image</span>
                <span className="text-sm text-dark-text-secondary">Choose a file from your device</span>
              </>
            )}
            <input
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              disabled={preparing}
              aria-label="Upload an image to scan"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-wait"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default ImageCapture;
