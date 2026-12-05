/**
 * Provider-agnostic voice contract. The UI and session logic depend ONLY on
 * this file; Gemini Live / OpenAI Realtime live behind adapters that implement
 * `VoiceProvider`, so the provider can be swapped without touching the app.
 */

/** Who holds the turn. Shown on the conversation screen. */
export type TurnState =
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'paused'
  | 'connection_lost'
  | 'ended';

export type VoiceGender = 'male' | 'female';

export interface VoiceConnectOptions {
  /** Short-lived credential issued by our backend. Never a real API key. */
  readonly token: string;
  readonly systemInstruction: string;
  readonly voice: VoiceGender;
  /** Our own session id (database), used to resume after a reconnection. */
  readonly sessionId: string;
}

/** Provider usage for one turn, used for cost measurement. */
export interface TokenUsage {
  readonly inputAudioTokens: number;
  readonly cachedInputTokens: number;
  readonly inputTextTokens: number;
  readonly outputAudioTokens: number;
  readonly outputTextTokens: number;
}

export interface TranscriptEvent {
  readonly role: 'user' | 'agent';
  readonly text: string;
}

export interface AgentAudioChunk {
  /** Identifies the agent response the audio belongs to (needed for barge-in). */
  readonly responseId: string;
  /** PCM 16-bit mono samples. */
  readonly pcm: Int16Array;
}

export interface VoiceProviderEvents {
  state: (state: TurnState) => void;
  audio: (chunk: AgentAudioChunk) => void;
  /** The provider detected that the user started speaking over the agent. */
  interrupted: (responseId: string) => void;
  transcript: (event: TranscriptEvent) => void;
  usage: (usage: TokenUsage) => void;
  disconnected: (reason: string) => void;
}

export interface VoiceProvider {
  readonly name: 'openai' | 'gemini' | 'mock';
  connect(options: VoiceConnectOptions): Promise<void>;
  /** Microphone audio, PCM 16-bit mono at the provider's sample rate. */
  sendAudio(pcm: Int16Array): void;
  /** Cancels the agent response in progress (user barge-in). */
  interrupt(): void;
  /** Real pause: stops sending audio so the time is not billed. */
  pause(): void;
  resume(): void;
  close(): Promise<void>;
  on<E extends keyof VoiceProviderEvents>(event: E, listener: VoiceProviderEvents[E]): () => void;
}
