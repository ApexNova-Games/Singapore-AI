import type { Server } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { Modality, type LiveServerMessage } from '@google/genai';
import { createGeminiClients } from './geminiClients.js';

export function attachLiveBridge(server: Server) {
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    const url = new URL(req.url || '/ws/live', 'http://localhost');
    const mode = url.searchParams.get('mode') || 'voice'; // 'voice' | 'translate' | 'transcribe'
    const targetLang = (url.searchParams.get('targetLang') || 'zh').slice(0, 12);

    const clients = createGeminiClients(false);
    if (!clients) {
      clientWs.send(
        JSON.stringify({
          error: 'Live API requires a GEMINI_API_KEY configured in Settings > Secrets.',
        }),
      );
      clientWs.close();
      return;
    }

    let session: Awaited<ReturnType<typeof clients.liveAi.live.connect>> | null = null;
    try {
      if (mode === 'translate') {
        session = await clients.liveAi.live.connect({
          model: 'gemini-4-live-translate',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode: targetLang,
              echoTargetLanguage: false,
            },
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                }
              }
            },
            onerror: (err) => {
              clientWs.send(JSON.stringify({ error: String(err) }));
            },
          },
        });
      } else if (mode === 'transcribe') {
        session = await clients.liveAi.live.connect({
          model: 'gemini-3.5-transcribe-live',
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: { languageCodes: [] },
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.interimInputTranscription?.text) {
                clientWs.send(JSON.stringify({ interimTranscript: content.interimInputTranscription.text }));
              }
              if (content?.inputTranscription?.text) {
                clientWs.send(JSON.stringify({ transcript: content.inputTranscription.text }));
              }
            },
            onerror: (err) => {
              clientWs.send(JSON.stringify({ error: String(err) }));
            },
          },
        });
      } else {
        session = await clients.liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
            },
            systemInstruction:
              'You are Singapore AI, developed by ApexNova Games. Be concise, warm, accurate, and knowledgeable about Singapore.',
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                }
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ interrupted: true }));
              }
            },
            onerror: (err) => {
              clientWs.send(JSON.stringify({ error: String(err) }));
            },
          },
        });
      }

      clientWs.send(JSON.stringify({ ready: true, mode }));
    } catch (err) {
      clientWs.send(
        JSON.stringify({
          error: err instanceof Error ? err.message : 'Unable to start Live API session.',
        }),
      );
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text && mode === 'voice') {
          session.sendRealtimeInput({ text: msg.text });
        }
      } catch {
        // Ignore malformed frame
      }
    });

    clientWs.on('close', () => {
      try {
        session?.close();
      } catch {
        // Ignore close error
      }
    });
  });

  return wss;
}
