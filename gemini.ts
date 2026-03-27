import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisResult } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export const extractGlossary = async (
  content: string, 
  categoryHint?: string, 
  languageFocus: 'both' | 'en-th' | 'th-en' = 'both',
  limit: number = 20
): Promise<AnalysisResult> => {
  const model = "gemini-3-flash-preview";
  
  // Check if categoryHint looks like a list of specific terms (comma separated)
  const isSpecificTerms = categoryHint && (categoryHint.includes(',') || categoryHint.split(' ').length > 3);

  const focusInstruction = {
    'both': 'EXTRACT BILINGUALLY: You must identify and extract BOTH English technical terms and Thai technical terms.',
    'en-th': 'STRICT ENGLISH-TO-THAI: ONLY extract English terms as the "term". Provide Thai translations. DO NOT extract Thai words as the primary "term".',
    'th-en': 'STRICT THAI-TO-ENGLISH: ONLY extract Thai terms as the "term". Provide English translations. DO NOT extract English words as the primary "term".'
  }[languageFocus];

  const systemInstruction = `
    You are a professional lexicographer and translator specializing in Thai-English technical terminology.
    Your goal is to extract a high-quality, bilingual glossary from the provided text.
    
    CRITICAL RULES:
    1. ${focusInstruction}
    2. CROSS-TRANSLATION: 
       - For English terms, provide the most accurate Thai translation.
       - For Thai terms, provide the most accurate English translation.
    3. TECHNICAL FOCUS: Focus on industry-specific vocabulary, technical jargon, and formal terms.
    4. CONTEXTUAL ACCURACY: Ensure the translation and description match the context of the provided text.
    5. THAI DESCRIPTIONS: All descriptions/definitions MUST be in Thai, regardless of the source language of the term.
    6. LANGUAGE CONSISTENCY: 
       - If focus is EN-TH: "term" MUST be English, "translation" MUST be Thai.
       - If focus is TH-EN: "term" MUST be Thai, "translation" MUST be English.
    7. EXTRACTION LIMIT: Extract EXACTLY ${limit} terms.
    ${isSpecificTerms ? `8. SPECIFIC TERMS: The user has provided specific terms they want to extract. You MUST prioritize these terms if they exist in the text.` : ""}
  `;

  const prompt = `
    Analyze the following text and extract a comprehensive Thai-English glossary.
    
    ${isSpecificTerms 
      ? `The user wants to extract these specific terms: "${categoryHint}". Search for these in the text and provide full glossary details for each.`
      : `Extract exactly ${limit} important technical terms. ${categoryHint ? `Focus on terms related to: ${categoryHint}` : ""}`
    }

    For each entry, you must provide:
    - term: The original term (MUST be ${languageFocus === 'th-en' ? 'Thai' : languageFocus === 'en-th' ? 'English' : 'either English or Thai'}).
    - translation: The cross-language translation (MUST be ${languageFocus === 'th-en' ? 'English' : 'Thai'}).
    - description: A clear, concise definition in THAI.
    - category: A logical category for the term.
    - context: The exact sentence or phrase where the term appears.
    - suggestions: 2-3 alternative translations or synonyms.
    - frequency: Number of occurrences in the text.
    - partOfSpeech: The grammatical category (Noun, Verb, etc.).

    Text to analyze:
    ---
    ${content.substring(0, 15000)}
    ---
  `;

  const response = await ai.models.generateContent({
    model,
    contents: [{ parts: [{ text: prompt }] }],
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          glossary: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                term: { type: Type.STRING },
                translation: { type: Type.STRING },
                description: { type: Type.STRING },
                category: { type: Type.STRING },
                context: { type: Type.STRING },
                suggestions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                },
                frequency: { type: Type.NUMBER },
                partOfSpeech: { type: Type.STRING }
              },
              required: ["term", "translation", "description", "category", "context", "suggestions", "frequency", "partOfSpeech"]
            }
          },
          suggestedCategories: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          }
        },
        required: ["glossary", "suggestedCategories"]
      }
    }
  });

  try {
    return JSON.parse(response.text || "{}") as AnalysisResult;
  } catch (error) {
    console.error("Failed to parse AI response:", error);
    return { glossary: [], suggestedCategories: [] };
  }
};
