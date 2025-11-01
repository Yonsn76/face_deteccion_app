import { FontAwesome } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Dimensions, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const { width, height } = Dimensions.get('window');

export default function WebcamScreen() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [detectionResults, setDetectionResults] = useState<any[]>([]);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);

  useEffect(() => {
    // Load face-api.js script dynamically
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/dist/face-api.js';
    script.onload = () => {
      init();
    };
    document.head.appendChild(script);

    async function init() {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (!video || !canvas) return;

      async function startVideo() {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 640, height: 480, facingMode: facingMode }
          });
          video.srcObject = stream;
          setIsCameraActive(true);
        } catch (err) {
          console.error('Error al acceder a la cámara:', err);
        }
      }

      async function loadModels() {
        const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/model';
        await Promise.all([
          (window as any).faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          (window as any).faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          (window as any).faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
          (window as any).faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
          (window as any).faceapi.nets.ageGenderNet.loadFromUri(MODEL_URL)
        ]);
        setIsModelLoaded(true);
      }

      video.addEventListener('play', () => {
        canvas.width = video.width;
        canvas.height = video.height;
        const interval = setInterval(async () => {
          if (!isModelLoaded) return;

          const detections = await (window as any).faceapi
            .detectAllFaces(video, new (window as any).faceapi.TinyFaceDetectorOptions())
            .withFaceLandmarks()
            .withFaceExpressions()
            .withAgeAndGender();

          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (detections.length > 0) {
            const resizedDetections = (window as any).faceapi.resizeResults(detections, {
              width: video.width,
              height: video.height
            });

            const results = resizedDetections.map((detection: any) => {
              const { age, gender, genderProbability, expressions } = detection;
              const maxExpression = Object.entries(expressions).reduce((a: [string, unknown], b: [string, unknown]) =>
                (a[1] as number) > (b[1] as number) ? a : b
              );

              const emotionTranslations: { [key: string]: string } = {
                'happy': 'Feliz',
                'sad': 'Triste',
                'angry': 'Enojado',
                'fearful': 'Asustado',
                'disgusted': 'Disgustado',
                'surprised': 'Sorprendido',
                'neutral': 'Neutral'
              };

              return {
                age: Math.round(age),
                gender: gender === 'male' ? 'Masculino' : 'Femenino',
                genderProbability: (genderProbability * 100).toFixed(0),
                emotion: emotionTranslations[maxExpression[0]] || maxExpression[0],
                emotionScore: (maxExpression[1] as number * 100).toFixed(0),
                box: detection.detection.box
              };
            });

            setDetectionResults(results);

            // Draw bounding boxes and text like in HTML example
            resizedDetections.forEach((detection: any) => {
              const box = detection.detection.box;
              const { age, gender, genderProbability, expressions } = detection;

              const maxExpression = Object.entries(expressions).reduce((a: [string, unknown], b: [string, unknown]) =>
                (a[1] as number) > (b[1] as number) ? a : b
              );
              const emotion = maxExpression[0];
              const emotionScore = (maxExpression[1] * 100).toFixed(0);

              const emotionTranslations: { [key: string]: string } = {
                'happy': 'Feliz',
                'sad': 'Triste',
                'angry': 'Enojado',
                'fearful': 'Asustado',
                'disgusted': 'Disgustado',
                'surprised': 'Sorprendido',
                'neutral': 'Neutral'
              };
              const emotionText = emotionTranslations[emotion] || emotion;

              // Dibuja rectángulo
              ctx.strokeStyle = '#56fca2';
              ctx.lineWidth = 3;
              ctx.strokeRect(box.x, box.y, box.width, box.height);

              // Texto con fondo oscuro y fuente clara
              ctx.font = 'bold 18px Arial';
              ctx.fillStyle = 'rgba(34, 255, 255, 0.95)';
              ctx.shadowColor = 'black';
              ctx.shadowBlur = 6;

              const info = [
                `Edad: ${Math.round(age)} años`,
                `Género: ${gender === 'male' ? 'Masculino' : 'Femenino'} (${(genderProbability * 100).toFixed(0)}%)`,
                `Emoción: ${emotionText} (${emotionScore}%)`
              ];
              info.forEach((text, i) => {
                ctx.fillText(text, box.x + 5, box.y + 20 + (i * 25));
              });

              ctx.shadowBlur = 0;
            });
          } else {
            setDetectionResults([]);
          }
        }, 100);

        return () => clearInterval(interval);
      });

      await startVideo();
      await loadModels();
    }

    return () => {
      // Cleanup script
      const scripts = document.querySelectorAll('script[src*="face-api"]');
      scripts.forEach(s => s.remove());
    };
  }, [isModelLoaded, facingMode]);

  const toggleCamera = async () => {
    const video = videoRef.current;
    if (!video) return;

    if (isCameraActive) {
      const stream = video.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      setIsCameraActive(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: facingMode }
        });
        video.srcObject = stream;
        setIsCameraActive(true);
      } catch (err) {
        console.error('Error al acceder a la cámara:', err);
      }
    }
  };

  const switchCamera = async () => {
    const video = videoRef.current;
    if (!video) return;

    // Stop current stream
    if (video.srcObject) {
      const stream = video.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
    }

    // Switch facing mode
    const newFacingMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(newFacingMode);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: newFacingMode }
      });
      video.srcObject = stream;
      setIsCameraActive(true);
    } catch (err) {
      console.error('Error al cambiar cámara:', err);
      Alert.alert('Error', 'No se pudo cambiar la cámara');
    }
  };

  const captureImage = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Draw current video frame to canvas
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Convert canvas to data URL
    const imageDataUrl = canvas.toDataURL('image/png');
    setCapturedImage(imageDataUrl);

    Alert.alert('Captura', 'Imagen capturada exitosamente');
  };

  return (
    <View style={styles.container}>
      {/* Camera View */}
      <View style={styles.cameraContainer}>
        <video
          ref={videoRef}
          width={width}
          height={height * 0.7}
          autoPlay
          muted
          playsInline
          style={styles.video}
        />
        <canvas
          ref={canvasRef}
          style={styles.canvas}
        />

        {/* Glassmorphism Overlay */}
        <View style={styles.overlay}>
          <View style={styles.header}>
            <Text style={styles.title}>Detección Facial</Text>
            <View style={styles.statusIndicator}>
              <View style={[styles.statusDot, isModelLoaded ? styles.statusActive : styles.statusInactive]} />
              <Text style={styles.statusText}>
                {isModelLoaded ? 'Modelo Cargado' : 'Cargando Modelo...'}
              </Text>
            </View>
          </View>

          {/* Compact Detection Results - Top Right Corner */}
          {detectionResults.length > 0 && (
            <View style={styles.compactResultsContainer}>
              {detectionResults.map((result, index) => (
                <View key={index} style={styles.compactResultCard}>
                  <Text style={styles.compactResultTitle}>Persona {index + 1}</Text>
                  <Text style={styles.compactResultText}>{result.age} años</Text>
                  <Text style={styles.compactResultText}>{result.gender}</Text>
                  <Text style={styles.compactResultText}>{result.emotion}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>

      {/* Camera Controls */}
      <View style={styles.controls}>
        <TouchableOpacity style={styles.controlButton} onPress={toggleCamera}>
          <FontAwesome
            name={isCameraActive ? "pause" : "play"}
            size={24}
            color="#56fca2"
          />
        </TouchableOpacity>
        <TouchableOpacity style={styles.captureButton} onPress={captureImage}>
          <View style={styles.captureInner} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.controlButton} onPress={switchCamera}>
          <FontAwesome name="rotate-right" size={24} color="#56fca2" />
        </TouchableOpacity>
      </View>

      {/* Captured Image Preview */}
      {capturedImage && (
        <View style={styles.capturedImageContainer}>
          <Text style={styles.capturedText}>Imagen Capturada:</Text>
          <img src={capturedImage} style={styles.capturedImage} alt="Captured" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  cameraContainer: {
    flex: 1,
    position: 'relative',
  },
  video: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
  },
  canvas: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 40,
  },
  title: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: 'bold',
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backdropFilter: 'blur(10px)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusActive: {
    backgroundColor: '#56fca2',
  },
  statusInactive: {
    backgroundColor: '#ff6b6b',
  },
  statusText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  compactResultsContainer: {
    position: 'absolute',
    top: 100,
    right: 20,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  compactResultCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    backdropFilter: 'blur(20px)',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    minWidth: 120,
    alignItems: 'center',
  },
  compactResultTitle: {
    color: '#56fca2',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  compactResultText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  controls: {
    position: 'absolute',
    bottom: 40,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  controlButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    backdropFilter: 'blur(20px)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    marginHorizontal: 20,
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    backdropFilter: 'blur(20px)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#56fca2',
  },
  captureInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#56fca2',
  },
  capturedImageContainer: {
    position: 'absolute',
    bottom: 140,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderRadius: 10,
    padding: 10,
  },
  capturedText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  capturedImage: {
    width: '100%',
    height: 100,
    objectFit: 'cover',
    borderRadius: 5,
  },
});
