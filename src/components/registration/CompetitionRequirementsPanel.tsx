import { Info } from 'lucide-react';
import type { CompetitionRegistrationSpec } from '../../lib/registrationApi';
import type { Competition } from '../../types/infrax';

interface CompetitionRequirementsPanelProps {
  competition: Competition;
  spec: CompetitionRegistrationSpec;
  compact?: boolean;
}

export function CompetitionRequirementsPanel({
  competition,
  spec,
  compact = false,
}: CompetitionRequirementsPanelProps) {
  const isTeam = spec.participationType === 'Team';

  const teamRequirementText = (() => {
    if (!isTeam) {
      return 'One student per registration.';
    }
    if (spec.competitionId === 'short-film') {
      return '1–10 team members, with at least one production role assigned per member.';
    }
    if (spec.competitionId === 'ict-quiz') {
      return 'Exactly 5 members, Grades 12–13.';
    }
    if (spec.competitionId === 'debate') {
      return 'Exactly 5 members (Grades 8–13).';
    }
    if (spec.minTeamMembers === spec.maxTeamMembers) {
      return `Exactly ${spec.minTeamMembers} team members.`;
    }
    return `${spec.minTeamMembers}–${spec.maxTeamMembers} team members.`;
  })();

  const rules: { label: string; text: string }[] = [
    {
      label: isTeam ? 'Team Size' : 'Entry Rule',
      text: teamRequirementText,
    },
    ...(isTeam
      ? [
          {
            label: 'Submission Leader',
            text: 'Only the team leader submits the registration on behalf of the team.',
          },
        ]
      : []),
    {
      label: 'Eligible Grades',
      text: `Grade ${spec.minGrade} to Grade ${spec.maxGrade} (${spec.allowedCategories.join(' & ')}).`,
    },
    ...(spec.onePerSchool
      ? [
          {
            label: 'School Limit',
            text: 'Maximum one team registration per school.',
          },
        ]
      : []),
    ...(spec.teacherInfoMode === 'required'
      ? [
          {
            label: 'Teacher-in-Charge',
            text: 'Teacher-in-Charge name and contact number are required.',
          },
        ]
      : spec.teacherInfoMode === 'optional'
        ? [
            {
              label: 'Teacher-in-Charge',
              text: 'Teacher-in-Charge details are optional for this track.',
            },
          ]
        : []),
  ];

  return (
    <div
      className={`rounded-lg border border-[#F4F5F0]/14 bg-[#0F110F] ${
        compact ? 'p-4' : 'p-5'
      }`}
    >
      <div className="flex items-start gap-3">
        <Info
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-[#AEDD00]"
        />
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm font-semibold text-[#F4F5F0]">
            Requirements · {competition.title}
          </p>
          <ol className="mt-2.5 space-y-1.5 font-sans text-xs leading-relaxed text-[#D1D4CC]">
            {rules.map((rule, idx) => (
              <li key={rule.label} className="flex items-baseline gap-2">
                <span className="font-display text-[11px] font-bold text-[#AEDD00] tabular-nums">
                  {idx + 1}.
                </span>
                <span>
                  <strong className="font-semibold text-[#F4F5F0]">
                    {rule.label}:
                  </strong>{' '}
                  {rule.text}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
