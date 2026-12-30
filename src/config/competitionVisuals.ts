import debateVisual from '../assets/images/comp_debate_1795835307903.jpg';
import graphicDesignVisual from '../assets/images/comp_graphic_design_photo_1795925290948.jpg';
import ictQuizVisual from '../assets/images/comp_ict_quiz_photo_1795925292691.jpg';
import presentationDesignVisual from '../assets/images/comp_presentation_design_photo_1795925291786.jpg';
import shortFilmVisual from '../assets/images/comp_short_film_1795835306416.jpg';
import videoEditingVisual from '../assets/images/comp_video_editing_photo_1795925293508.jpg';
import webDesignVisual from '../assets/images/comp_web_design_photo_1795925292961.jpg';

export const COMPETITION_VISUALS: Record<string, string> = {
  'graphic-design': graphicDesignVisual,
  'short-film': shortFilmVisual,
  'presentation-design': presentationDesignVisual,
  'web-design': webDesignVisual,
  'ict-quiz': ictQuizVisual,
  debate: debateVisual,
  'video-editing': videoEditingVisual,
};

export function getCompetitionVisual(slug: string): string | null {
  return COMPETITION_VISUALS[slug] ?? null;
}
