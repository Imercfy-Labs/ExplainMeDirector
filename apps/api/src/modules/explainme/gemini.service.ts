import { Injectable } from '@nestjs/common';
import { GoogleGenerativeAI } from '@google/generative-ai';
import * as path from 'path';
import * as fs from 'fs';

export interface GenerateDirectorInput {
  subject: string;
  grade: number;
  lessonTitle: string;
  conceptTitle: string;
  language: string;
  targetDurationSec: number;
  conceptText: string;
}

@Injectable()
export class GeminiService {
  private genAI: GoogleGenerativeAI | null = null;
  private systemPrompt: string = '';
  private userPromptTemplate: string = '';
  private repairPromptTemplate: string = '';

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
    if (apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey);
    }
    this.loadPrompts();
  }

  private loadPrompts() {
    const candidates = [
      path.join(process.cwd(), 'src', 'prompts'),
      path.join(process.cwd(), 'dist', 'prompts'),
      path.join(process.cwd(), 'dist', 'src', 'prompts'),
      path.join(process.cwd(), '../../apps/api/src/prompts'),
    ];
    let dir: string | null = null;
    for (const d of candidates) {
      if (fs.existsSync(path.join(d, 'director.system.txt'))) {
        dir = d;
        break;
      }
    }
    if (dir) {
      try {
        this.systemPrompt = fs.readFileSync(path.join(dir, 'director.system.txt'), 'utf-8');
        this.userPromptTemplate = fs.readFileSync(path.join(dir, 'director.user.txt'), 'utf-8');
        this.repairPromptTemplate = fs.readFileSync(path.join(dir, 'director.repair.txt'), 'utf-8');
      } catch {
        // leave defaults empty
      }
    }
  }

  isAvailable(): boolean {
    return this.genAI !== null && this.systemPrompt.length > 0;
  }

  private fillTemplate(template: string, vars: Record<string, string | number>): string {
    let out = template;
    for (const [key, value] of Object.entries(vars)) {
      out = out.replace(new RegExp(`{{${key}}}`, 'g'), String(value));
    }
    return out;
  }

  private extractJson(text: string): string {
    const trimmed = text.trim();
    const fence = trimmed.match(/^```(?:json)?\s*([\s\S]*?)```$/m);
    if (fence) return fence[1].trim();
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) return trimmed.slice(start, end + 1);
    return trimmed;
  }

  async generateDirectorJson(input: GenerateDirectorInput): Promise<Record<string, unknown>> {
    if (!this.genAI) {
      throw new Error('Gemini API key not configured (set GEMINI_API_KEY or GOOGLE_API_KEY)');
    }
    const model = this.genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
      systemInstruction: this.systemPrompt || undefined,
    });

    const userContent = this.fillTemplate(this.userPromptTemplate, {
      subject: input.subject,
      grade: input.grade,
      lessonTitle: input.lessonTitle,
      conceptTitle: input.conceptTitle,
      language: input.language,
      targetDurationSec: input.targetDurationSec,
      conceptText: input.conceptText,
    });

    const maxRetries = 2;
    let lastError: Error | null = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await model.generateContent(userContent);
        const response = result.response;
        const text = response.text();
        if (!text) {
          throw new Error('Gemini returned empty response');
        }
        const jsonStr = this.extractJson(text);
        return JSON.parse(jsonStr) as Record<string, unknown>;
      } catch (e) {
        lastError = e instanceof Error ? e : new Error(String(e));
        const isNetworkError = lastError.message.includes('fetch failed') || lastError.message.includes('ECONNREFUSED') || lastError.message.includes('ETIMEDOUT');
        if (attempt < maxRetries && isNetworkError) {
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
          continue;
        }
        throw new Error(
          `Gemini API error${isNetworkError ? ' (network/connectivity issue)' : ''}: ${lastError.message}. ` +
            `Check your internet connection, firewall/proxy settings, and ensure generativelanguage.googleapis.com is accessible.`,
        );
      }
    }
    throw lastError || new Error('Unknown error');
  }

  async repairDirectorJson(
    input: GenerateDirectorInput,
    ajvErrors: unknown[],
  ): Promise<Record<string, unknown>> {
    if (!this.genAI) {
      throw new Error('Gemini API key not configured');
    }
    const model = this.genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
      systemInstruction: this.systemPrompt || undefined,
    });

    const repairContent = this.fillTemplate(this.repairPromptTemplate, {
      ajvErrors: JSON.stringify(ajvErrors, null, 2),
      subject: String(input.subject),
      grade: input.grade,
      lessonTitle: input.lessonTitle,
      conceptTitle: input.conceptTitle,
      targetDurationSec: input.targetDurationSec,
    });

    const maxRetries = 2;
    let lastError: Error | null = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await model.generateContent(repairContent);
        const text = result.response.text();
        if (!text) {
          throw new Error('Gemini repair returned empty response');
        }
        const jsonStr = this.extractJson(text);
        return JSON.parse(jsonStr) as Record<string, unknown>;
      } catch (e) {
        lastError = e instanceof Error ? e : new Error(String(e));
        const isNetworkError = lastError.message.includes('fetch failed') || lastError.message.includes('ECONNREFUSED') || lastError.message.includes('ETIMEDOUT');
        if (attempt < maxRetries && isNetworkError) {
          await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
          continue;
        }
        throw new Error(
          `Gemini API error${isNetworkError ? ' (network/connectivity issue)' : ''}: ${lastError.message}. ` +
            `Check your internet connection, firewall/proxy settings, and ensure generativelanguage.googleapis.com is accessible.`,
        );
      }
    }
    throw lastError || new Error('Unknown error');
  }
}
