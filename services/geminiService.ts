import { GoogleGenAI, Type } from "@google/genai";
import { UserProfileData, ContactInfo } from '../types';

// SECURITY: this module still calls Gemini directly from the browser, which
// means the API key is inlined into the bundle by vite.config.ts and is readable
// by anyone who opens DevTools. That is acceptable only for local development.
//
// Before deploying anywhere public, this call must move behind a server-side
// endpoint that holds the key. See docs/ROADMAP.md, Phase 0.

let client: GoogleGenAI | null = null;

/**
 * Build the client on first use rather than at import time.
 *
 * Constructing at module scope meant a missing key threw before React mounted,
 * so a fresh clone with no .env rendered a blank white page with no explanation.
 */
function getClient(): GoogleGenAI {
  if (client) return client;

  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error(
      "No Gemini API key configured. Copy .env.example to .env.local and set GEMINI_API_KEY, then restart the dev server."
    );
  }

  client = new GoogleGenAI({ apiKey });
  return client;
}

// `required` matters: without it the model may legally return {} and the app
// would treat an empty object as a successful scan.
const responseSchema = {
  type: Type.OBJECT,
  properties: {
    businessName: { type: Type.STRING, description: "The name of the business or organization." },
    personName: { type: Type.STRING, description: "The full name of the contact person." },
    designation: { type: Type.STRING, description: "The job title or designation of the person." },
    phoneNumber: { type: Type.STRING, description: "The primary contact phone number, including country code if shown." },
    email: { type: Type.STRING, description: "The primary contact email address." },
    website: { type: Type.STRING, description: "The business website URL." },
    socialMedia: {
      type: Type.ARRAY,
      description: "A list of social media profile URLs (e.g., LinkedIn, Twitter).",
      items: { type: Type.STRING }
    },
    industry: { type: Type.STRING, description: "The industry or sector the business operates in." },
    notes: { type: Type.STRING, description: "Any other relevant information that could help categorize the business or personalize a message." },
    generatedEmail: {
      type: Type.STRING,
      description: "A professional and friendly introductory email based on the user's profile and the extracted contact information. It should be ready to send."
    },
    generatedSms: {
      type: Type.STRING,
      description: "A concise and friendly introductory SMS/WhatsApp message based on the user's profile and the extracted contact information. It should be ready to send."
    }
  },
  required: ['generatedEmail', 'generatedSms'],
};

const RETRYABLE_STATUS = [429, 500, 502, 503, 504];
const MAX_ATTEMPTS = 3;

function isRetryable(error: unknown): boolean {
  const status = (error as { status?: number })?.status;
  if (typeof status === 'number') return RETRYABLE_STATUS.includes(status);
  // The SDK sometimes surfaces the status only in the message text.
  const message = (error as Error)?.message ?? '';
  return RETRYABLE_STATUS.some(code => message.includes(String(code)));
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export interface ScanInput {
  base64: string;
  mimeType: string;
}

export const extractAndGenerate = async (
  image: ScanInput,
  userProfile: UserProfileData
): Promise<ContactInfo> => {
  const imagePart = {
    inlineData: {
      // Previously hardcoded to image/jpeg, which mislabelled HEIC uploads from
      // iPhones. Callers now normalise the image and report its real type.
      mimeType: image.mimeType,
      data: image.base64,
    },
  };

  const textPart = {
    text: `
      **Primary Task: High-Fidelity OCR and Data Extraction**

      1.  **Perform OCR:** Use Optical Character Recognition to read all text from the attached image. The image could be a business card, a storefront sign, or a digital screenshot. Be highly accurate.
      2.  **Extract Key Information:** From the recognized text, identify and extract the contact and business details. If a piece of information is not present in the image, leave the corresponding JSON field empty.

      **Secondary Task: Personalized Content Generation**

      3.  **Use Extracted Data:** Take the information you just extracted.
      4.  **Generate Outreach Messages:** Using the extracted data and my profile details below, create a personalized email and a personalized SMS/WhatsApp message. The messages should be professional, friendly, and tailored to the contact. **Crucially, replace placeholders like '[Recipient Name]' with the actual extracted names.**

      **My Profile for Content Generation:**
      - My Business Name: ${userProfile.businessName}
      - What I Offer: ${userProfile.businessDetails}
      - My Goal for this Outreach: ${userProfile.outreachGoal}

      **Final Output:**
      Return a single, valid JSON object that adheres to the provided schema. This object must contain both the information you extracted and the two messages you generated.
    `,
  };

  const ai = getClient();
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: { parts: [imagePart, textPart] },
        config: {
          responseMimeType: "application/json",
          responseSchema: responseSchema,
        },
      });

      // `response.text` is undefined when the model returns nothing or the
      // response is blocked, which previously surfaced as a bare TypeError.
      const jsonString = response.text?.trim();
      if (!jsonString) {
        throw new Error(
          "The model returned an empty response. The image may have been unreadable or blocked by a safety filter."
        );
      }

      try {
        return JSON.parse(jsonString) as ContactInfo;
      } catch {
        console.error("Failed to parse JSON response from Gemini:", jsonString);
        throw new Error("Received a malformed response from the AI model.");
      }
    } catch (error) {
      lastError = error;
      if (attempt === MAX_ATTEMPTS || !isRetryable(error)) break;
      // Exponential backoff: 1s, then 2s.
      await wait(2 ** (attempt - 1) * 1000);
    }
  }

  throw lastError;
};
