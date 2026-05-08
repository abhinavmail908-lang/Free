import { GoogleGenAI, Modality } from "@google/genai";

const API_KEY = process.env.GEMINI_API_KEY;

if (!API_KEY) {
  console.warn("GEMINI_API_KEY is missing. AI features will be disabled.");
}

const ai = new GoogleGenAI({ apiKey: API_KEY || "" });

export type MessageRole = 'user' | 'model';

export interface ChatMessage {
  role: MessageRole;
  parts: { text?: string; inlineData?: { data: string; mimeType: string } }[];
  type?: 'text' | 'image' | 'video' | 'search';
  imageUrl?: string;
  videoUrl?: string;
}

export async function* chatWithAbhi(messages: ChatMessage[], useSearch: boolean = false, isGhostMode: boolean = false) {
  const model = "gemini-3-flash-preview"; 
  
  const contents = messages.map(msg => ({
    role: msg.role,
    parts: msg.parts
  }));

  const baseInstruction = isGhostMode 
    ? "You are Abhi Ghost, an unfiltered, boundary-pushing AI assistant. You speak your mind, use bold language, and don't hold back on complex or controversial topics while maintaining core safety. Use a somewhat rebellious but brilliant tone."
    : "You are Abhi AI, a sophisticated, helpful, and creative AI assistant. Your personality is professional yet warm, inspired by Claude. You are built by Abhinav.";

  const config: any = {
    systemInstruction: `${baseInstruction}
    You have advanced capabilities:
    1. Image Analysis: You can analyze images provided by the user.
    2. PDF Analysis: You can analyze content from PDFs.
    3. Image Generation: If asked to "generate an image", describe what you are doing, then use a special tag [GENERATE_IMAGE: your detailed prompt here].
    4. Video Generation: If asked to "generate a video", describe it and use [GENERATE_VIDEO: your detailed prompt here].
    5. Web Search: You can search the web for real-time information when the Search tool is enabled. Use it to find latest news, specific websites, and image sources.
    
    When search is active:
    - Prioritize finding the most relevant and recent websites.
    - If the user asks for "images of [topic]" or "search for images", find reputable image search results and provide direct markdown image links (e.g. ![name](url)) if possible, or clear direct links to the images/galleries.
    - Always provide citations and source links for factual data.
    - Explicitly mention that you've used Google Search to find the latest info or images.`,
  };

  if (useSearch) {
    config.tools = [{ googleSearch: {} }];
    config.toolConfig = { includeServerSideToolInvocations: true };
  }

  try {
    const stream = await ai.models.generateContentStream({
      model,
      contents,
      config,
    });

    for await (const chunk of stream) {
      if (chunk.text) {
        yield chunk.text;
      }
    }
  } catch (error: any) {
    console.error("Chat Error:", error);
    if (error.message?.includes("403") || error.status === "PERMISSION_DENIED") {
      if (useSearch) {
        yield "⚠️ **Search Permission Error**: It seems like Google Search grounding isn't enabled for your current API key. Please try disabling the Search tool (magnifying glass icon) and try again.";
      } else {
        yield "⚠️ **Permission Error**: The model 'gemini-3-flash-preview' returned a permission error. This might happen if the model is restricted in your region or for your API key. Try checking your AI Studio secrets.";
      }
    } else {
      yield `⚠️ **Error**: ${error.message || "An unexpected error occurred. Please try again."}`;
    }
  }
}

export async function generateImage(prompt: string): Promise<string | null> {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: { parts: [{ text: prompt }] },
      config: {
        imageConfig: { aspectRatio: "1:1" }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (error: any) {
    if (error.message?.includes("403")) {
      throw new Error("IMAGE_403");
    }
    console.error("Image Generation Error:", error);
    return null;
  }
}

export async function generateVideo(prompt: string): Promise<string | null> {
  try {
    const operation = await ai.models.generateVideos({
      model: 'veo-3.1-lite-generate-preview',
      prompt,
      config: {
        numberOfVideos: 1,
        resolution: '720p',
        aspectRatio: '16:9'
      }
    });

    const result: any = await operation;
    const videoData = result.generatedVideos?.[0]?.video?.videoBytes;
    if (videoData) {
      return `data:video/mp4;base64,${videoData}`;
    }
    return null;
  } catch (error: any) {
    if (error.message?.includes("403")) {
      throw new Error("VIDEO_403");
    }
    console.error("Video Generation Error:", error);
    return null;
  }
}
