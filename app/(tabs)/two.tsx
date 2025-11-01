import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { FontAwesome } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useRef, useState } from 'react';
import { Alert, Dimensions, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const { width } = Dimensions.get('window');

export default function UploadImageScreen() {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [detectionResults, setDetectionResults] = useState<any[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const colorScheme = useColorScheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a la galería para seleccionar imágenes.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 1,
    });

    if (!result.canceled) {
      setSelectedImage(result.assets[0].uri);
      setDetectionResults([]);
      processImage(result.assets[0].uri);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a la cámara para tomar fotos.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 1,
    });

    if (!result.canceled) {
      setSelectedImage(result.assets[0].uri);
      setDetectionResults([]);
      processImage(result.assets[0].uri);
    }
  };

  const processImage = async (imageUri: string) => {
    setIsProcessing(true);
    try {
      // Load face-api.js if not loaded
      if (!(window as any).faceapi) {
        await new Promise((resolve) => {
          const script = document.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/dist/face-api.js';
          script.onload = resolve;
          document.head.appendChild(script);
        });
      }

      // Load models if not loaded
      const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/model';
      await Promise.all([
        (window as any).faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        (window as any).faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        (window as any).faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
        (window as any).faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        (window as any).faceapi.nets.ageGenderNet.loadFromUri(MODEL_URL)
      ]);

      // Convert image URI to HTMLImageElement
      const img = document.createElement('img');
      img.crossOrigin = 'anonymous';
      img.src = imageUri;

      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      // Detect faces
      const detections = await (window as any).faceapi
        .detectAllFaces(img, new (window as any).faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks()
        .withFaceExpressions()
        .withAgeAndGender();

      if (detections.length > 0) {
        const resizedDetections = (window as any).faceapi.resizeResults(detections, {
          width: img.width,
          height: img.height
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

        // Draw on canvas
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            canvas.width = img.width;
            canvas.height = img.height;
            ctx.drawImage(img, 0, 0);

            results.forEach((result: any) => {
              const box = result.box;
              ctx.strokeStyle = '#56fca2';
              ctx.lineWidth = 3;
              ctx.strokeRect(box.x, box.y, box.width, box.height);

              ctx.font = 'bold 18px Arial';
              ctx.fillStyle = 'rgba(34, 255, 255, 0.95)';
              ctx.shadowColor = 'black';
              ctx.shadowBlur = 6;

              const info = [
                `Edad: ${result.age} años`,
                `Género: ${result.gender} (${result.genderProbability}%)`,
                `Emoción: ${result.emotion} (${result.emotionScore}%)`
              ];
              info.forEach((text, i) => {
                ctx.fillText(text, box.x + 5, box.y + 20 + (i * 25));
              });

              ctx.shadowBlur = 0;
            });
          }
        }
      } else {
        Alert.alert('Sin detección', 'No se detectaron rostros en la imagen.');
      }
    } catch (error) {
      console.error('Error procesando imagen:', error);
      Alert.alert('Error', 'Error al procesar la imagen. Inténtalo de nuevo.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: Colors[colorScheme ?? 'light'].background }]}>
      <Text style={[styles.title, { color: Colors[colorScheme ?? 'light'].text }]}>
        Subir Imagen para Detección
      </Text>

      <View style={styles.buttonContainer}>
        <TouchableOpacity style={styles.button} onPress={pickImage}>
          <Text style={styles.buttonText}>Seleccionar Imagen</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.button} onPress={takePhoto}>
          <Text style={styles.buttonText}>Tomar Foto</Text>
        </TouchableOpacity>
      </View>

      {selectedImage && (
        <View style={styles.imageContainer}>
          <Image source={{ uri: selectedImage }} style={styles.image} />
          <canvas
            ref={canvasRef}
            style={styles.canvas}
          />
        </View>
      )}

      {/* Cuadrado para mostrar emociones debajo de la imagen */}
      {selectedImage && (
        <View style={styles.emotionsSquare}>
          {detectionResults.length > 0 ? (
            <View style={styles.emotionsContent}>
              {detectionResults.map((result, index) => (
                <View key={index} style={styles.emotionItem}>
                  <Text style={styles.emotionText}>
                    Persona {index + 1}: {result.emotion}
                  </Text>
                  <Text style={styles.emotionDetails}>
                    Edad: {result.age} | Género: {result.gender}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.noEmotionsText}>
              {isProcessing ? 'Detectando emociones...' : 'No se detectaron emociones'}
            </Text>
          )}
        </View>
      )}

      {isProcessing && (
        <Text style={[styles.processing, { color: Colors[colorScheme ?? 'light'].text }]}>
          Procesando imagen...
        </Text>
      )}

      {detectionResults.length > 0 && (
        <View style={styles.resultsContainer}>
          {detectionResults.map((result, index) => (
            <View key={index} style={styles.resultCard}>
              <View style={styles.resultHeader}>
                <FontAwesome name="user" size={20} color="#56fca2" />
                <Text style={styles.resultTitle}>Persona {index + 1}</Text>
              </View>
              <View style={styles.resultDetails}>
                <View style={styles.detailRow}>
                  <FontAwesome name="birthday-cake" size={16} color="#56fca2" />
                  <Text style={styles.detailText}>{result.age} años</Text>
                </View>
                <View style={styles.detailRow}>
                  <FontAwesome name="venus-mars" size={16} color="#56fca2" />
                  <Text style={styles.detailText}>{result.gender} ({result.genderProbability}%)</Text>
                </View>
                <View style={styles.detailRow}>
                  <FontAwesome name="smile-o" size={16} color="#56fca2" />
                  <Text style={styles.detailText}>{result.emotion} ({result.emotionScore}%)</Text>
                </View>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 30,
    textAlign: 'center',
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: 20,
  },
  button: {
    backgroundColor: '#56fca2',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: 10,
    flex: 1,
    marginHorizontal: 5,
  },
  buttonText: {
    color: '#000',
    fontSize: 18,
    fontWeight: 'bold',
  },
  imageContainer: {
    position: 'relative',
    marginBottom: 20,
  },
  image: {
    width: width * 0.8,
    height: (width * 0.8) * 0.75,
    borderRadius: 10,
  },
  canvas: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: width * 0.8,
    height: (width * 0.8) * 0.75,
  },
  processing: {
    fontSize: 16,
    marginTop: 20,
  },
  resultsContainer: {
    width: '100%',
    marginTop: 20,
  },
  resultCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    backdropFilter: 'blur(20px)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: '#56fca2',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 10,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  resultTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  resultDetails: {
    gap: 8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailText: {
    color: '#e0e0e0',
    fontSize: 14,
    marginLeft: 8,
    fontWeight: '500',
  },
  emotionsSquare: {
    width: width * 0.8,
    minHeight: 100,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 15,
    padding: 15,
    marginTop: 20,
    borderWidth: 2,
    borderColor: '#56fca2',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 10,
  },
  emotionsContent: {
    width: '100%',
  },
  emotionItem: {
    marginBottom: 10,
    padding: 12,
    backgroundColor: 'rgba(86, 252, 162, 0.15)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#56fca2',
  },
  emotionText: {
    color: '#56fca2',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  emotionDetails: {
    color: '#ffffff',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 5,
  },
  noEmotionsText: {
    color: '#56fca2',
    fontSize: 16,
    textAlign: 'center',
    fontStyle: 'italic',
  },
});
