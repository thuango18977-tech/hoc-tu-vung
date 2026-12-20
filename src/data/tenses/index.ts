import type { Tense, TenseId } from '../../lib/tenses';
import presentSimple from './present-simple';
import presentContinuous from './present-continuous';
import presentPerfect from './present-perfect';
import pastSimple from './past-simple';
import pastContinuous from './past-continuous';
import pastPerfect from './past-perfect';
import futureSimple from './future-simple';
import beGoingTo from './be-going-to';

/** The 8 tenses in the order of the book (Units 5–12). Content written for this app. */
export const TENSES: Tense[] = [presentSimple, presentContinuous, presentPerfect, pastSimple, pastContinuous, pastPerfect, futureSimple, beGoingTo];

export const tenseById = (id: string | undefined): Tense | undefined => TENSES.find(t => t.id === (id as TenseId));
