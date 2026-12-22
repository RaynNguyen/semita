import type { BusyChange, ConceptQuestion, EmailChange } from './types'

const off = () => Promise.reject(new Error('The local AI is not running.'))
export const aiReady = async (): Promise<boolean> => false
export const readEmail = (_email: string): Promise<EmailChange[]> => off()
export const readBusy = (_text: string): Promise<BusyChange | null> => off()
export const readNotes = (_photo: Blob): Promise<string> => off()
export const draftQuestions = (_notes: string): Promise<ConceptQuestion[]> => off()
