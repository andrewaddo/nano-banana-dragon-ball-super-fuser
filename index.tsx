/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Modality } from "@google/genai";

const ai = new GoogleGenAI({apiKey: process.env.API_KEY});

// --- DOM Element References ---
const uploadSection = document.getElementById('upload-section')!;
const loadingSection = document.getElementById('loading-section')!;
const resultSection = document.getElementById('result-section')!;
const fuseButton = document.getElementById('fuse-button') as HTMLButtonElement;
const resetButton = document.getElementById('reset-button') as HTMLButtonElement;
const retryButton = document.getElementById('retry-button') as HTMLButtonElement;
const resultImage = document.getElementById('result-image') as HTMLImageElement;

// Error Modal Elements
const errorModal = document.getElementById('error-modal')!;
const errorMessage = document.getElementById('error-message')!;
const closeErrorButton = document.getElementById('close-error-button')!;

// Input and Preview Elements
const fileInputs = [
  document.getElementById('file-input-1') as HTMLInputElement,
  document.getElementById('file-input-2') as HTMLInputElement,
];
const previews = [
  document.getElementById('preview-1') as HTMLImageElement,
  document.getElementById('preview-2') as HTMLImageElement,
];
const clearButtons = [
  document.getElementById('clear-btn-1') as HTMLButtonElement,
  document.getElementById('clear-btn-2') as HTMLButtonElement,
];
const uploadLabels = [
    document.querySelector('label[for="file-input-1"]') as HTMLLabelElement,
    document.querySelector('label[for="file-input-2"]') as HTMLLabelElement,
]

// --- Application State ---
interface ImageState {
  base64: string;
  mimeType: string;
}
let uploadedImages: [ImageState | null, ImageState | null] = [null, null];
let isLoading = false;

// --- Helper Functions ---

/**
 * Resizes and converts an image file to a base64 JPEG string.
 * Ensures the image's largest dimension is no more than 512px.
 * @param file The image file to process.
 * @returns A promise that resolves with the base64 string and 'image/jpeg' MIME type.
 */
function processAndResizeImage(file: File): Promise<ImageState> {
  const MAX_SIZE = 512;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (event) => {
      if (!event.target?.result) {
        return reject(new Error("File could not be read."));
      }
      const img = new Image();
      img.src = event.target.result as string;

      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;

        if (width > height) {
          if (width > MAX_SIZE) {
            height *= MAX_SIZE / width;
            width = MAX_SIZE;
          }
        } else {
          if (height > MAX_SIZE) {
            width *= MAX_SIZE / height;
            height = MAX_SIZE;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          return reject(new Error('Could not get canvas context.'));
        }

        ctx.drawImage(img, 0, 0, width, height);

        // Convert to JPEG format with 90% quality
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const base64 = dataUrl.split(',')[1];

        if (base64) {
          resolve({ base64, mimeType: 'image/jpeg' });
        } else {
          reject(new Error("Failed to convert canvas to base64."));
        }
      };

      img.onerror = (error) => reject(new Error(`Image load error: ${error}`));
    };

    reader.onerror = (error) => reject(new Error(`File reader error: ${error}`));
    reader.readAsDataURL(file);
  });
}

/**
 * Toggles the enabled state of the fuse button based on image uploads.
 */
function updateFuseButtonState(): void {
  fuseButton.disabled = !(uploadedImages[0] && uploadedImages[1]);
}

/**
 * Displays the error modal with a specific message.
 * @param message The error message to display.
 */
function showError(message: string): void {
  errorMessage.textContent = message;
  errorModal.classList.remove('hidden');
}


// --- UI State Management ---

/**
 * Resets the application to its initial state.
 */
function resetApp(): void {
  isLoading = false;
  uploadedImages = [null, null];
  
  fileInputs.forEach(input => input.value = '');
  previews.forEach((preview, index) => {
    preview.src = '';
    preview.classList.remove('visible');
    uploadLabels[index].classList.remove('hidden');
    clearButtons[index].classList.add('hidden');
  });
  
  uploadSection.classList.remove('hidden');
  loadingSection.classList.add('hidden');
  resultSection.classList.add('hidden');
  errorModal.classList.add('hidden');
  resultImage.src = '';
  
  updateFuseButtonState();
}

/**
 * Shows the loading state.
 */
function showLoading(): void {
    isLoading = true;
    uploadSection.classList.add('hidden');
    loadingSection.classList.remove('hidden');
    resultSection.classList.add('hidden');
}

/**
 * Shows the final result.
 * @param imageBase64 The base64 string of the generated image.
 */
function showResult(imageBase64: string): void {
    isLoading = false;
    loadingSection.classList.add('hidden');
    resultImage.src = `data:image/png;base64,${imageBase64}`;
    resultSection.classList.remove('hidden');
}


// --- Event Handlers ---

/**
 * Handles file selection for an input element.
 * @param index The index of the file input (0 or 1).
 */
async function handleFileSelect(index: 0 | 1): Promise<void> {
  const file = fileInputs[index].files?.[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showError('Please upload a valid image file (JPEG, PNG, etc.).');
    fileInputs[index].value = ''; // Reset the file input
    return;
  }

  try {
    const imageState = await processAndResizeImage(file);
    uploadedImages[index] = imageState;
    
    previews[index].src = `data:${imageState.mimeType};base64,${imageState.base64}`;
    previews[index].classList.add('visible');
    uploadLabels[index].classList.add('hidden');
    clearButtons[index].classList.remove('hidden');
    
    updateFuseButtonState();
  } catch (error) {
    console.error("Error processing file:", error);
    showError("Could not process the selected image. Please try another one.");
    resetApp();
  }
}

/**
 * Clears a selected image.
 * @param index The index of the image to clear (0 or 1).
 */
function clearImage(index: 0 | 1): void {
    uploadedImages[index] = null;
    fileInputs[index].value = '';
    previews[index].src = '';
    previews[index].classList.remove('visible');
    uploadLabels[index].classList.remove('hidden');
    clearButtons[index].classList.add('hidden');
    updateFuseButtonState();
}

/**
 * Handles the click event for the "Fuse!" button.
 */
async function handleFuseClick(): Promise<void> {
  if (isLoading || !uploadedImages[0] || !uploadedImages[1]) {
    return;
  }

  showLoading();

  try {
    const imageParts = [
      { inlineData: { data: uploadedImages[0].base64, mimeType: uploadedImages[0].mimeType } },
      { inlineData: { data: uploadedImages[1].base64, mimeType: uploadedImages[1].mimeType } },
    ];

    const prompt = `Act as a master digital artist specializing in photo-realistic human synthesis. Your task is to fuse the two people in the provided images into a single, completely new person.

      **Critical Fusion Instructions:**
      1.  **Create a Genetic Blend:** The final image must be a believable, photo-realistic portrait of a new individual who looks like a plausible genetic combination of the two source people.
      2.  **Synthesize, Don't Swap:** Do NOT simply copy the face of one person onto the body of the other. This is forbidden.
      3.  **Blend Key Features:** Intelligently blend facial features. For example:
          *   **Face Shape:** Create a new jawline and cheekbone structure that is a composite of the two originals.
          *   **Eyes:** The eyes should be a mix of color, shape, and spacing from both individuals.
          *   **Nose & Mouth:** Synthesize a new nose and mouth that are a harmonious blend.
          *   **Hair:** Create a new hairstyle and color that combines elements from both.
      4.  **Output:** The result must be a single, front-facing portrait of the new person.`;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image-preview',
      contents: {
        parts: [...imageParts, { text: prompt }],
      },
      config: {
        responseModalities: [Modality.IMAGE, Modality.TEXT],
      },
    });

    const imagePart = response.candidates?.[0]?.content.parts.find(part => part.inlineData);
    
    if (imagePart?.inlineData?.data) {
        showResult(imagePart.inlineData.data);
    } else {
        console.error("API Response did not contain an image:", response);
        throw new Error("The fusion was unsuccessful. The model didn't return an image.");
    }
  } catch (error) {
    console.error("Gemini API Error:", error);
    showError(error instanceof Error ? error.message : "An unknown error occurred during fusion.");
    resetApp();
  }
}

// --- Initialization ---

function main() {
    fileInputs[0].addEventListener('change', () => handleFileSelect(0));
    fileInputs[1].addEventListener('change', () => handleFileSelect(1));
    
    clearButtons[0].addEventListener('click', () => clearImage(0));
    clearButtons[1].addEventListener('click', () => clearImage(1));
    
    fuseButton.addEventListener('click', handleFuseClick);
    resetButton.addEventListener('click', resetApp);
    retryButton.addEventListener('click', handleFuseClick);
    closeErrorButton.addEventListener('click', () => errorModal.classList.add('hidden'));

    // Initial setup
    resetApp();
}

main();