import type { Dispatch, SetStateAction } from "react";
import {
  emptySubfactor,
  type GuidelineCriterion,
  type GuidelineDraft,
  type GuidelineFactor,
  type GuidelineSubfactor,
} from "@/lib/guideline-draft";

export type UpdateFactor = (
  factorId: string,
  patch: Partial<GuidelineFactor>,
) => void;

export type UpdateSubfactor = (
  factorId: string,
  subfactorId: string,
  patch: Partial<GuidelineSubfactor>,
) => void;

export type UpdateCriterion = (
  factorId: string,
  subfactorId: string,
  criterionId: string,
  patch: Partial<GuidelineCriterion>,
) => void;

/**
 * Immutable edit helpers over the draft's factor tree, plus the per-factor
 * view of which subfactor accordions are open.
 */
export function useFactorActions({
  draft,
  setDraft,
  openSubfactorIds,
  setOpenSubfactorIds,
}: {
  draft: GuidelineDraft;
  setDraft: Dispatch<SetStateAction<GuidelineDraft>>;
  openSubfactorIds: string[];
  setOpenSubfactorIds: Dispatch<SetStateAction<string[]>>;
}) {
  const update = (patch: Partial<GuidelineDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const setFactors = (factors: GuidelineFactor[]) => update({ factors });

  const openSubfactorsFor = (factor: GuidelineFactor) => {
    const ids = new Set(factor.subfactors.map((s) => s.id));
    return openSubfactorIds.filter((id) => ids.has(id));
  };

  const setOpenSubfactorsFor = (factor: GuidelineFactor, value: string[]) => {
    const ids = new Set(factor.subfactors.map((s) => s.id));
    setOpenSubfactorIds((prev) => [
      ...prev.filter((id) => !ids.has(id)),
      ...value,
    ]);
  };

  const addSubfactor = (factor: GuidelineFactor) => {
    const subfactor = emptySubfactor();
    updateFactor(factor.id, { subfactors: [...factor.subfactors, subfactor] });
    setOpenSubfactorIds((prev) => [...prev, subfactor.id]);
  };

  const updateFactor: UpdateFactor = (factorId, patch) => {
    setFactors(
      draft.factors.map((f) => (f.id === factorId ? { ...f, ...patch } : f)),
    );
  };

  const updateSubfactor: UpdateSubfactor = (factorId, subfactorId, patch) => {
    const factor = draft.factors.find((f) => f.id === factorId);
    if (!factor) return;
    updateFactor(factorId, {
      subfactors: factor.subfactors.map((s) =>
        s.id === subfactorId ? { ...s, ...patch } : s,
      ),
    });
  };

  const updateCriterion: UpdateCriterion = (
    factorId,
    subfactorId,
    criterionId,
    patch,
  ) => {
    const factor = draft.factors.find((f) => f.id === factorId);
    const subfactor = factor?.subfactors.find((s) => s.id === subfactorId);
    if (!factor || !subfactor) return;
    updateSubfactor(factorId, subfactorId, {
      criteria: subfactor.criteria.map((c) =>
        c.id === criterionId ? { ...c, ...patch } : c,
      ),
    });
  };

  return {
    update,
    setFactors,
    openSubfactorsFor,
    setOpenSubfactorsFor,
    addSubfactor,
    updateFactor,
    updateSubfactor,
    updateCriterion,
  };
}
