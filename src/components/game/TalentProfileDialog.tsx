import React, { useMemo, useState } from 'react';
import type { GameState, Project } from '@/types/game';
import { formatMoneyCompact } from '@/utils/money';
import { useGameStore } from '@/game/store';
import { useUiStore } from '@/game/uiStore';
import { Badge } from '@/components/ui/badge';
import { TalentPortrait } from '@/components/ui/talent-portrait';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ReleaseDetailsDialog } from './ReleaseDetailsDialog';
import {
  ACTING_SKILL_LABELS,
  DIRECTING_SKILL_LABELS,
  getActingSkillAverage,
  getActingSkills,
  getDirectingSkillAverage,
  getDirectingSkills,
} from '@/utils/talentSkills';

interface SkillRating {
  label: string;
  value: number;
}

const SkillRatings: React.FC<{ skills: SkillRating[] }> = ({ skills }) => (
  <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
    {skills.map(({ label, value }) => (
      <div key={label} className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span>{label}</span>
          <span className="font-semibold tabular-nums">{Math.round(value)}</span>
        </div>
        <Progress value={Math.max(0, Math.min(100, value))} aria-label={`${label}: ${Math.round(value)}`} />
      </div>
    ))}
  </div>
);

function findReleaseById(gameState: GameState, projectId: string): Project | null {
  const player = (gameState.projects || []).find((p) => p.id === projectId);
  if (player) return player;

  const all = (gameState.allReleases || []).find(
    (r): r is Project => !!r && 'script' in (r as any) && (r as any).id === projectId
  );

  return all || null;
}

export const TalentProfileDialog: React.FC = () => {
  const gameState = useGameStore((s) => s.game);
  const [activeRelease, setActiveRelease] = useState<Project | null>(null);
  const talentProfileId = useUiStore((s) => s.talentProfileId);
  const closeTalentProfile = useUiStore((s) => s.closeTalentProfile);

  const talent = useMemo(() => {
    if (!gameState || !talentProfileId) return null;
    return gameState.talent.find(t => t.id === talentProfileId) || null;
  }, [gameState, talentProfileId]);

  const relationships = useMemo(() => {
    if (!gameState || !talent || !talent.relationships) return [] as Array<{ id: string; name: string; type: string; note?: string }>;

    return Object.entries(talent.relationships)
      .map(([otherId, type]) => {
        const other = gameState.talent.find(t => t.id === otherId);
        return {
          id: otherId,
          name: other?.name || otherId,
          type,
          note: talent.relationshipNotes?.[otherId],
        };
      })
      .slice(0, 12);
  }, [gameState, talent]);

  const skillProfile = useMemo(() => {
    if (!talent) return null;
    if (talent.type === 'actor') {
      const skills = getActingSkills(talent);
      return {
        title: 'Acting skills',
        average: getActingSkillAverage(talent),
        skills: ACTING_SKILL_LABELS.map(({ key, label }) => ({ label, value: skills[key] })),
      };
    }
    if (talent.type === 'director') {
      const skills = getDirectingSkills(talent);
      return {
        title: 'Directing skills',
        average: getDirectingSkillAverage(talent),
        skills: DIRECTING_SKILL_LABELS.map(({ key, label }) => ({ label, value: skills[key] })),
      };
    }
    return null;
  }, [talent]);

  return (
    <Dialog
      open={!!talentProfileId}
      onOpenChange={(open) => {
        if (!open) closeTalentProfile();
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-4">
            {talent && <TalentPortrait talent={talent} size="sm" />}
            <span>{talent ? talent.name : 'Talent Profile'}</span>
          </DialogTitle>
        </DialogHeader>

        {!gameState || !talent ? (
          <div className="text-sm text-muted-foreground">Talent not found.</div>
        ) : (
          <ScrollArea className="max-h-[70vh] pr-4">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="capitalize">{talent.type}</Badge>
                <Badge variant="secondary">Rep: {Math.round(talent.reputation || 0)}/100</Badge>
                {typeof talent.fame === 'number' && (
                  <Badge variant="secondary">Fame: {Math.round(talent.fame)}/100</Badge>
                )}
                <Badge variant="outline">Age: {talent.age}</Badge>
                <Badge variant="outline">Exp: {talent.experience}y</Badge>
                <Badge variant="outline" className="capitalize">{talent.contractStatus}</Badge>
                <Badge variant="secondary">Value: {formatMoneyCompact(talent.marketValue || 0)}</Badge>
              </div>

              {(talent.archetype || talent.biography) && (
                <div className="space-y-1">
                  {talent.archetype && (
                    <p className="text-sm font-medium">{talent.archetype}</p>
                  )}
                  {talent.biography && (
                    <p className="text-sm text-muted-foreground">{talent.biography}</p>
                  )}
                </div>
              )}

              {skillProfile && (
                <>
                  <Separator />
                  <section aria-label={skillProfile.title} className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold">{skillProfile.title}</h3>
                      <Badge variant="secondary">Overall {Math.round(skillProfile.average)}/100</Badge>
                    </div>
                    <SkillRatings skills={skillProfile.skills} />
                  </section>
                </>
              )}

              {((talent.narratives || []).length > 0 || (talent.movementTags || []).length > 0) && (
                <div className="space-y-2">
                  {(talent.narratives || []).length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {(talent.narratives || []).slice(0, 10).map((n, i) => (
                        <Badge key={i} variant="outline">{n}</Badge>
                      ))}
                    </div>
                  )}
                  {(talent.movementTags || []).length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {(talent.movementTags || []).slice(0, 10).map((t, i) => (
                        <Badge key={i} variant="secondary">{t}</Badge>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(talent.traits || []).length > 0 && (
                <div className="space-y-2">
                  <div className="text-sm font-medium">Traits</div>
                  <div className="flex flex-wrap gap-2">
                    {(talent.traits || []).slice(0, 12).map((t) => (
                      <Badge key={t} variant="outline">{t}</Badge>
                    ))}
                  </div>
                </div>
              )}

              {(talent.genres || []).length > 0 && (
                <div className="space-y-2">
                  <div className="text-sm font-medium">Genres</div>
                  <div className="flex flex-wrap gap-2">
                    {(talent.genres || []).slice(0, 12).map((g) => (
                      <Badge key={g} variant="secondary" className="capitalize">{g}</Badge>
                    ))}
                  </div>
                </div>
              )}

              {(talent.awards || []).length > 0 && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <div className="text-sm font-medium">Awards</div>
                    <div className="space-y-2">
                      {(talent.awards || [])
                        .slice()
                        .sort((a: any, b: any) => (b.year || 0) - (a.year || 0))
                        .slice(0, 8)
                        .map((a: any, i: number) => (
                          <div key={a.id || i} className="rounded border p-2 text-sm">
                            <div className="font-medium">
                              {(a.year ? `${a.year} ` : '') + (a.ceremony || 'Award')} — {a.category || 'Award'}
                            </div>
                            {(a.projectTitle || a.projectId) && (
                              <div className="text-muted-foreground">{a.projectTitle || a.projectId}</div>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                </>
              )}

              {(talent.filmography || []).length > 0 && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <div className="text-sm font-medium">Filmography</div>
                    <div className="space-y-2">
                      {(talent.filmography || [])
                        .slice()
                        .sort((a, b) => (b.year || 0) - (a.year || 0))
                        .slice(0, 12)
                        .map((f) => {
                          const release = findReleaseById(gameState, f.projectId);

                          return (
                            <div key={f.projectId} className="rounded border p-2 text-sm">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <div className="font-medium">{f.year ? `${f.year} — ` : ''}{f.title}</div>
                                  <div className="text-muted-foreground">
                                    {f.role}
                                    {typeof f.boxOffice === 'number' ? ` • ${formatMoneyCompact(f.boxOffice)}` : ''}
                                  </div>
                                </div>
                                {release && (
                                  <Button size="sm" variant="outline" onClick={() => setActiveRelease(release)}>
                                    View
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </>
              )}

              {(talent.careerEvolution || []).length > 0 && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <div className="text-sm font-medium">Career events</div>
                    <div className="space-y-2">
                      {(talent.careerEvolution || [])
                        .slice()
                        .sort((a, b) => (b.year || 0) - (a.year || 0) || (b.week || 0) - (a.week || 0))
                        .slice(0, 12)
                        .map((e: any, i: number) => (
                          <div key={`${e.type}:${e.year}:${e.week}:${i}`} className="rounded border p-2 text-sm">
                            <div className="font-medium">{(e.year ? `${e.year} ` : '') + (e.type || 'event')}</div>
                            <div className="text-muted-foreground">{e.description}</div>
                          </div>
                        ))}
                    </div>
                  </div>
                </>
              )}

              {relationships.length > 0 && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <div className="text-sm font-medium">Relationships</div>
                    <div className="space-y-2">
                      {relationships.map((r) => (
                        <div key={r.id} className="rounded border p-2 text-sm">
                          <div className="font-medium">{r.name} — {r.type}</div>
                          {r.note && <div className="text-muted-foreground">{r.note}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </ScrollArea>
        )}
      {gameState && (
        <ReleaseDetailsDialog
          gameState={gameState}
          project={activeRelease}
          open={!!activeRelease}
          onOpenChange={(open) => {
            if (!open) setActiveRelease(null);
          }}
        />
      )}
      </DialogContent>
    </Dialog>
  );
};
