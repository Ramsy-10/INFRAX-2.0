import { getCompetitionSpec } from './registrationApi';
import type {
  Competition,
  PortalRegistrationRecord,
  RegistrationCategory,
} from '../types/infrax';

export const WHATSAPP_GROUP_LINKS = {
  intra: 'https://chat.whatsapp.com/CJxqTM6SvYcEjN6TWPckz3',
  inter: 'https://chat.whatsapp.com/CjA4oW44KiWHTiXZsHNW2T',
} as const;

export interface WhatsAppGroupInvitation {
  key: 'intra' | 'inter';
  categoryLabel: 'Intra-School' | 'Inter-School';
  networkName: string;
  url: string;
}

const INTRA_INVITATION: WhatsAppGroupInvitation = {
  key: 'intra',
  categoryLabel: 'Intra-School',
  networkName: 'InfraX 2027 · Intra-School Group',
  url: WHATSAPP_GROUP_LINKS.intra,
};

const INTER_INVITATION: WhatsAppGroupInvitation = {
  key: 'inter',
  categoryLabel: 'Inter-School',
  networkName: 'InfraX 2027 · Inter-School Group',
  url: WHATSAPP_GROUP_LINKS.inter,
};

function resolveCategoriesForRegistration(
  registration: Pick<
    PortalRegistrationRecord,
    'competitionId' | 'registrationCategory'
  >,
  competitions: readonly Competition[]
): RegistrationCategory[] {
  const matchedComp = competitions.find(
    (comp) => comp.id === registration.competitionId
  );
  const spec = getCompetitionSpec(registration.competitionId);

  if (matchedComp) {
    if (matchedComp.category === 'Intra-School') {
      return ['Intra-School'];
    }
    if (matchedComp.category === 'Inter-School') {
      return ['Inter-School'];
    }
    if (matchedComp.category === 'Intra-School & Inter-School') {
      if (
        registration.registrationCategory === 'Intra-School' ||
        registration.registrationCategory === 'Inter-School'
      ) {
        return [registration.registrationCategory];
      }
      return ['Intra-School', 'Inter-School'];
    }
  }

  if (
    registration.registrationCategory === 'Intra-School' ||
    registration.registrationCategory === 'Inter-School'
  ) {
    return [registration.registrationCategory];
  }

  if (spec && spec.allowedCategories.length > 0) {
    return [...spec.allowedCategories];
  }

  return [];
}

export function getWhatsAppGroupInvitations(
  registrations: readonly Pick<
    PortalRegistrationRecord,
    'competitionId' | 'registrationCategory'
  >[],
  competitions: readonly Competition[] = []
): WhatsAppGroupInvitation[] {
  let includeIntra = false;
  let includeInter = false;

  for (const reg of registrations) {
    const categories = resolveCategoriesForRegistration(reg, competitions);
    if (categories.includes('Intra-School')) {
      includeIntra = true;
    }
    if (categories.includes('Inter-School')) {
      includeInter = true;
    }
  }

  const invitations: WhatsAppGroupInvitation[] = [];
  if (includeIntra) invitations.push(INTRA_INVITATION);
  if (includeInter) invitations.push(INTER_INVITATION);
  return invitations;
}
