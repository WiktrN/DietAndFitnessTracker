import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dumbbell,
  Play,
  Plus,
  Check,
  Timer,
  Trash2,
  History,
  X,
  ChevronDown,
  ChevronUp,
  Pencil,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from '../services/api';
import { playRestFinishedSound, unlockRestSound } from '../utils/sound';
import { UnifiedCalendar } from './UnifiedCalendar';
import { translations, useLanguage } from '../utils/i18n';
import type { SetLog, WorkoutSession, WorkoutTemplate } from '../types/api';

const MUSCLE_GROUPS = [
  'Klatka',
  'Plecy',
  'Nogi',
  'Barki',
  'Biceps',
  'Triceps',
  'Brzuch',
  'Cardio',
];

function parseUtcTimestamp(iso: string): number {
  if (!iso) return Date.now();
  const normalized = iso.endsWith('Z') || iso.includes('+') ? iso : `${iso}Z`;
  return new Date(normalized).getTime();
}

export function WorkoutTab() {
  const [lang] = useLanguage();
  const isEn = lang === 'en';
  const t = translations[lang];

  const translateMuscleGroup = (mg: string) => {
    if (!isEn) return mg;
    const lower = mg.toLowerCase();
    if (lower === 'klatka') return 'Chest';
    if (lower === 'plecy') return 'Back';
    if (lower === 'nogi') return 'Legs';
    if (lower === 'barki') return 'Shoulders';
    if (lower === 'brzuch') return 'Abs';
    return mg;
  };

  const today = useMemo(() => new Date(), []);

  const [subView, setSubView] = useState<'plans' | 'history'>('plans');
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(null);
  const [editingHistorySession, setEditingHistorySession] = useState<WorkoutSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [managePlansMode, setManagePlansMode] = useState(false);
  const [confirmDeleteTemplate, setConfirmDeleteTemplate] = useState<WorkoutTemplate | null>(null);

  const [histYear, setHistYear] = useState(today.getFullYear());
  const [histMonth, setHistMonth] = useState(today.getMonth());
  const [historySessions, setHistorySessions] = useState<WorkoutSession[]>([]);
  const [workoutDates, setWorkoutDates] = useState<Set<string>>(new Set());
  const [selectedHistoryDate, setSelectedHistoryDate] = useState<string | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(null);
  const [confirmDeleteSession, setConfirmDeleteSession] = useState<WorkoutSession | null>(null);

  const [expandedTemplateId, setExpandedTemplateId] = useState<number | null>(null);
  const [editingSetsExercises, setEditingSetsExercises] = useState<Record<string, boolean>>({});
  const [cardioDistances, setCardioDistances] = useState<Record<number, string>>({});

  const [showAddExerciseForm, setShowAddExerciseForm] = useState(false);
  const [newExerciseForm, setNewExerciseForm] = useState({
    exerciseName: '',
    muscleGroup: 'Plecy',
    exerciseType: 'Strength' as 'Strength' | 'Cardio',
    restSeconds: 120,
    cardioIncline: 7,
    cardioDistanceKm: 2.5,
  });

  const [unfinishedWarningCount, setUnfinishedWarningCount] = useState<number | null>(null);

  const [elapsedWorkoutSeconds, setElapsedWorkoutSeconds] = useState(0);
  const [restRemaining, setRestRemaining] = useState<number>(0);
  const [restTotal, setRestTotal] = useState<number>(0);
  const [restExerciseName, setRestExerciseName] = useState<string>('');
  const soundPlayedRef = useRef<boolean>(false);
  const restEndTimeRef = useRef<number | null>(null);

  const [showNewPlanForm, setShowNewPlanForm] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<number | null>(null);
  const [planFormError, setPlanFormError] = useState<string | null>(null);
  const [planName, setPlanName] = useState('');
  const [planExercises, setPlanExercises] = useState([
    {
      exerciseName: '',
      muscleGroup: 'Klatka',
      exerciseType: 'Strength' as 'Strength' | 'Cardio',
      targetSets: 3,
      restSeconds: 120,
      cardioIncline: 7,
      cardioDistanceKm: 2.5,
      notes: '',
    },
  ]);

  const loadPlansAndActive = async () => {
    try {
      setLoading(true);
      setError(null);
      const tpls = await api.getWorkoutTemplates();
      setTemplates(tpls);

      try {
        const active = await api.getActiveSession();
        setActiveSession(active);
      } catch {
        setActiveSession(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Error loading workout plans.'
          : 'Błąd ładowania planów treningowych.'
      );
    } finally {
      setLoading(false);
    }
  };

  const loadHistoryData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [hist, dates] = await Promise.all([
        api.getWorkoutHistory(histYear, histMonth + 1, 50),
        api.getMonthlyWorkoutDates(histYear, histMonth + 1).catch(() => [] as string[]),
      ]);
      setHistorySessions(hist);
      setWorkoutDates(new Set(dates));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Error loading workout history.'
          : 'Błąd ładowania historii treningów.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlansAndActive();
  }, []);

  useEffect(() => {
    if (subView === 'history') {
      loadHistoryData();
    }
  }, [subView, histYear, histMonth]);

  useEffect(() => {
    if (!activeSession) {
      setElapsedWorkoutSeconds(0);
      return;
    }

    const updateElapsed = () => {
      const started = parseUtcTimestamp(activeSession.startedAt);
      const diff = Math.max(0, Math.floor((Date.now() - started) / 1000));
      setElapsedWorkoutSeconds(diff);
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [activeSession]);

  useEffect(() => {
    if (restRemaining <= 0 || !restEndTimeRef.current) return;

    const timer = setInterval(() => {
      if (!restEndTimeRef.current) return;
      const left = Math.ceil((restEndTimeRef.current - Date.now()) / 1000);
      if (left <= 0) {
        restEndTimeRef.current = null;
        if (!soundPlayedRef.current) {
          soundPlayedRef.current = true;
          playRestFinishedSound();
        }
        setRestRemaining(0);
      } else {
        setRestRemaining(left);
      }
    }, 250);

    return () => clearInterval(timer);
  }, [restRemaining > 0]);

  const startRestTimer = (seconds: number, exerciseName: string) => {
    if (seconds <= 0) return;
    unlockRestSound();
    soundPlayedRef.current = false;
    restEndTimeRef.current = Date.now() + seconds * 1000;
    setRestTotal(seconds);
    setRestRemaining(seconds);
    setRestExerciseName(exerciseName);
  };

  const adjustRestTimer = (deltaSeconds: number) => {
    if (!restEndTimeRef.current) return;
    const nextEnd = restEndTimeRef.current + deltaSeconds * 1000;
    const nextRemaining = Math.max(0, Math.ceil((nextEnd - Date.now()) / 1000));
    if (nextRemaining <= 0) {
      restEndTimeRef.current = null;
      setRestRemaining(0);
      return;
    }
    restEndTimeRef.current = nextEnd;
    setRestRemaining(nextRemaining);
    if (deltaSeconds > 0) {
      setRestTotal((tVal) => tVal + deltaSeconds);
    }
  };

  const moveTemplate = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= templates.length) return;

    const copy = [...templates];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    setTemplates(copy);

    try {
      await api.reorderWorkoutTemplates(copy.map((tItem) => tItem.id));
    } catch {
      await loadPlansAndActive();
    }
  };

  const openNewPlanForm = () => {
    if (showNewPlanForm) {
      setShowNewPlanForm(false);
      return;
    }
    setEditingTemplateId(null);
    setExpandedTemplateId(null);
    setPlanFormError(null);
    setPlanName('');
    setPlanExercises([
      {
        exerciseName: '',
        muscleGroup: 'Klatka',
        exerciseType: 'Strength',
        targetSets: 3,
        restSeconds: 120,
        cardioIncline: 7,
        cardioDistanceKm: 2.5,
        notes: '',
      },
    ]);
    setShowNewPlanForm(true);
  };

  const toggleInlineEditPlan = (tpl: WorkoutTemplate) => {
    if (editingTemplateId === tpl.id) {
      setEditingTemplateId(null);
      setPlanFormError(null);
      return;
    }
    setShowNewPlanForm(false);
    setExpandedTemplateId(null);
    setEditingTemplateId(tpl.id);
    setPlanFormError(null);
    setPlanName(tpl.name);
    setPlanExercises(
      tpl.exercises.map((ex) => ({
        exerciseName: ex.exerciseName,
        muscleGroup: ex.muscleGroup || 'Klatka',
        exerciseType: ex.exerciseType || 'Strength',
        targetSets: Math.min(15, ex.targetSets),
        restSeconds: ex.exerciseType === 'Cardio' ? 0 : Math.max(120, ex.restSeconds),
        cardioIncline: 7,
        cardioDistanceKm: 2.5,
        notes: ex.notes ?? '',
      }))
    );
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlanFormError(null);

    if (!planName.trim()) {
      setPlanFormError(isEn ? 'Enter a workout plan name.' : 'Podaj nazwę planu treningowego.');
      return;
    }

    if (planExercises.length === 0) {
      setPlanFormError(
        isEn
          ? 'The plan must contain at least one exercise.'
          : 'Plan musi zawierać przynajmniej jedno ćwiczenie.'
      );
      return;
    }

    const emptyExerciseIndex = planExercises.findIndex((ex) => ex.exerciseName.trim() === '');
    if (emptyExerciseIndex !== -1) {
      setPlanFormError(
        isEn
          ? `Exercise #${emptyExerciseIndex + 1} has no name.`
          : `Ćwiczenie #${emptyExerciseIndex + 1} nie ma wpisanej nazwy.`
      );
      return;
    }

    const payload = {
      name: planName.trim().slice(0, 40),
      exercises: planExercises.map((ex, idx) => {
        const isCardio = ex.exerciseType === 'Cardio' || ex.muscleGroup === 'Cardio';
        const autoCardioNote = isCardio
          ? `${isEn ? 'Incline' : 'Nachylenie'}: ${ex.cardioIncline}% • ${
              isEn ? 'Distance' : 'Dystans'
            }: ${ex.cardioDistanceKm} km${ex.notes.trim() ? ` • ${ex.notes.trim()}` : ''}`
          : ex.notes.trim();

        return {
          exerciseName: ex.exerciseName.trim().slice(0, 40),
          orderIndex: idx + 1,
          targetSets: isCardio ? 1 : Math.min(Math.max(1, ex.targetSets), 15),
          restSeconds: isCardio ? 0 : Math.min(Math.max(120, ex.restSeconds), 3600),
          notes: autoCardioNote.slice(0, 100) || undefined,
          muscleGroup: ex.muscleGroup,
          exerciseType: (isCardio ? 'Cardio' : 'Strength') as 'Cardio' | 'Strength',
        };
      }),
    };

    try {
      if (editingTemplateId) {
        await api.updateWorkoutTemplate(editingTemplateId, payload);
      } else {
        await api.createWorkoutTemplate(payload);
      }
      setShowNewPlanForm(false);
      setEditingTemplateId(null);
      await loadPlansAndActive();
    } catch (err) {
      setPlanFormError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save workout plan.'
          : 'Nie udało się zapisać planu.'
      );
    }
  };

  const handleStartTemplate = async (templateId: number) => {
    try {
      setError(null);
      setUnfinishedWarningCount(null);
      setEditingSetsExercises({});
      const session = await api.startWorkoutFromTemplate(templateId);
      setActiveSession(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to start workout.'
          : 'Nie udało się rozpocząć treningu.'
      );
    }
  };

  const currentSession = editingHistorySession ?? activeSession;
  const isHistoryEditMode = editingHistorySession !== null;

  const updateCurrentSessionState = (updated: WorkoutSession) => {
    if (isHistoryEditMode) {
      setEditingHistorySession(updated);
    } else {
      setActiveSession(updated);
    }
  };

  const handleToggleOrSaveSet = async (
    set: SetLog,
    weightKg: number,
    reps: number,
    restSeconds: number,
    exerciseName: string
  ) => {
    if (!currentSession) return;
    const nextCompleted = isHistoryEditMode ? true : !set.isCompleted;
    const safeWeight = Math.min(Math.max(0, Math.round(weightKg * 10) / 10), 1000);
    const safeReps = Math.min(Math.max(0, Math.round(reps)), 250);

    if (!isHistoryEditMode && nextCompleted && restSeconds > 0) {
      unlockRestSound();
    }

    try {
      const updated = await api.updateSet(set.id, {
        weightKg: safeWeight,
        reps: safeReps,
        isCompleted: nextCompleted,
      });

      const updatedExercises = currentSession.exercises.map((ex) => ({
        ...ex,
        sets: ex.sets.map((s) => (s.id === updated.id ? updated : s)),
      }));

      const newVolume = updatedExercises
        .filter((e) => e.exerciseType !== 'Cardio' && e.muscleGroup !== 'Cardio')
        .flatMap((e) => e.sets)
        .filter((s) => s.isCompleted)
        .reduce((acc, s) => acc + s.weightKg * s.reps, 0);

      updateCurrentSessionState({
        ...currentSession,
        totalVolumeKg: Math.round(newVolume * 10) / 10,
        exercises: updatedExercises,
      });

      if (!isHistoryEditMode && nextCompleted) {
        startRestTimer(restSeconds, exerciseName);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Error saving set.'
          : 'Błąd zapisu serii.'
      );
    }
  };

  const handleDeleteSet = async (setId: number, exerciseName: string) => {
    if (!currentSession) return;
    try {
      await api.deleteSet(setId);
      const updatedExercises = currentSession.exercises
        .map((ex) => {
          if (ex.exerciseName !== exerciseName) return ex;
          const filtered = ex.sets
            .filter((s) => s.id !== setId)
            .map((s, idx) => ({ ...s, setNumber: idx + 1 }));
          return { ...ex, sets: filtered };
        })
        .filter((ex) => ex.sets.length > 0);

      const newVolume = updatedExercises
        .filter((e) => e.exerciseType !== 'Cardio' && e.muscleGroup !== 'Cardio')
        .flatMap((e) => e.sets)
        .filter((s) => s.isCompleted)
        .reduce((acc, s) => acc + s.weightKg * s.reps, 0);

      updateCurrentSessionState({
        ...currentSession,
        totalVolumeKg: Math.round(newVolume * 10) / 10,
        exercises: updatedExercises,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to delete set.'
          : 'Nie udało się usunąć serii.'
      );
    }
  };

  const handleAddSet = async (
    exerciseName: string,
    restSeconds: number,
    muscleGroup: string,
    exerciseType: 'Strength' | 'Cardio'
  ) => {
    if (!currentSession) return;
    const existing = currentSession.exercises.find((e) => e.exerciseName === exerciseName);
    if (existing && existing.sets.length >= 15) {
      setError(
        isEn
          ? 'Reached the maximum limit of 15 sets per exercise.'
          : 'Osiągnięto maksymalny limit 15 serii dla jednego ćwiczenia.'
      );
      return;
    }

    try {
      setError(null);
      const newSet = await api.addSetToSession(
        currentSession.id,
        exerciseName,
        restSeconds,
        muscleGroup,
        exerciseType
      );
      const updatedExercises = existing
        ? currentSession.exercises.map((ex) =>
            ex.exerciseName === exerciseName ? { ...ex, sets: [...ex.sets, newSet] } : ex
          )
        : [
            ...currentSession.exercises,
            {
              exerciseName,
              exerciseOrder: currentSession.exercises.length + 1,
              restSeconds,
              muscleGroup,
              exerciseType,
              sets: [newSet],
            },
          ];

      updateCurrentSessionState({ ...currentSession, exercises: updatedExercises });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to add set.'
          : 'Nie udało się dodać serii.'
      );
    }
  };

  const handleAddNewExerciseToSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newExerciseForm.exerciseName.trim().slice(0, 40);
    if (!trimmed) return;

    const isCardio = newExerciseForm.exerciseType === 'Cardio';
    await handleAddSet(
      trimmed,
      isCardio ? 0 : Math.max(120, newExerciseForm.restSeconds),
      newExerciseForm.muscleGroup,
      newExerciseForm.exerciseType
    );

    setNewExerciseForm((prev) => ({ ...prev, exerciseName: '' }));
    setShowAddExerciseForm(false);
  };

  const handleRemoveExerciseFromSession = async (exerciseName: string) => {
    if (!currentSession) return;
    try {
      await api.removeExerciseFromSession(currentSession.id, exerciseName);
      const updatedExercises = currentSession.exercises.filter(
        (ex) => ex.exerciseName !== exerciseName
      );
      updateCurrentSessionState({ ...currentSession, exercises: updatedExercises });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to remove exercise.'
          : 'Nie udało się usunąć ćwiczenia.'
      );
    }
  };

  const handleFinishClick = () => {
    if (!activeSession) return;
    const uncompletedSets = activeSession.exercises
      .flatMap((e) => e.sets)
      .filter((s) => !s.isCompleted).length;

    if (uncompletedSets > 0) {
      setUnfinishedWarningCount(uncompletedSets);
      return;
    }

    confirmFinishWorkout();
  };

  const confirmFinishWorkout = async () => {
    if (!activeSession) return;
    try {
      await api.finishSession(activeSession.id);
      setActiveSession(null);
      setUnfinishedWarningCount(null);
      restEndTimeRef.current = null;
      setRestRemaining(0);
      await loadPlansAndActive();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Error finishing workout.'
          : 'Błąd kończenia treningu.'
      );
    }
  };

  const formatTime = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const filteredHistorySessions = useMemo(() => {
    if (!selectedHistoryDate) return historySessions;
    return historySessions.filter((s) => s.startedAt.startsWith(selectedHistoryDate));
  }, [historySessions, selectedHistoryDate]);

  const renderPlanFieldsForm = (submitLabel: string, onCancel?: () => void) => (
    <form onSubmit={handleSavePlan} className="space-y-3">
      {planFormError && (
        <div className="bg-red-950/60 border border-red-800 text-red-200 text-xs rounded-xl p-2.5 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{planFormError}</span>
        </div>
      )}

      <input
        type="text"
        maxLength={40}
        value={planName}
        onChange={(e) => {
          setPlanName(e.target.value);
          if (planFormError) setPlanFormError(null);
        }}
        placeholder={t.planNamePlaceholder}
        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
      />

      <div className="space-y-2">
        {planExercises.map((ex, idx) => {
          const isCardio = ex.exerciseType === 'Cardio' || ex.muscleGroup === 'Cardio';

          return (
            <div
              key={idx}
              className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 space-y-2"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  maxLength={40}
                  value={ex.exerciseName}
                  onChange={(e) => {
                    const copy = [...planExercises];
                    copy[idx].exerciseName = e.target.value;
                    setPlanExercises(copy);
                    if (planFormError) setPlanFormError(null);
                  }}
                  placeholder={t.exerciseNamePlaceholder}
                  className="flex-1 min-w-0 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                />
                {planExercises.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlanExercises(planExercises.filter((_, i) => i !== idx));
                      if (planFormError) setPlanFormError(null);
                    }}
                    className="text-zinc-500 hover:text-red-400 p-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {isCardio ? (
                <div className="grid grid-cols-12 gap-1.5 items-center">
                  <div className="col-span-5">
                    <select
                      value={ex.muscleGroup}
                      onChange={(e) => {
                        const copy = [...planExercises];
                        const val = e.target.value;
                        copy[idx].muscleGroup = val;
                        copy[idx].exerciseType = val === 'Cardio' ? 'Cardio' : 'Strength';
                        if (val !== 'Cardio' && copy[idx].restSeconds < 120) {
                          copy[idx].restSeconds = 120;
                        }
                        setPlanExercises(copy);
                      }}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs text-white"
                    >
                      {MUSCLE_GROUPS.map((mg) => (
                        <option key={mg} value={mg}>
                          {translateMuscleGroup(mg)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-3 relative">
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={30}
                      value={ex.cardioIncline}
                      onChange={(e) => {
                        const copy = [...planExercises];
                        copy[idx].cardioIncline = Math.min(30, Math.max(0, Number(e.target.value)));
                        setPlanExercises(copy);
                      }}
                      className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-2 pr-6 py-1.5 text-xs text-center text-white"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-zinc-500">
                      %
                    </span>
                  </div>

                  <div className="col-span-4 relative">
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={100}
                      value={ex.cardioDistanceKm}
                      onChange={(e) => {
                        const copy = [...planExercises];
                        copy[idx].cardioDistanceKm = Math.min(
                          100,
                          Math.max(0, Number(e.target.value))
                        );
                        setPlanExercises(copy);
                      }}
                      className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-2 pr-7 py-1.5 text-xs text-center text-white"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-zinc-500">
                      km
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-12 gap-1.5 items-center">
                  <div className="col-span-5">
                    <select
                      value={ex.muscleGroup}
                      onChange={(e) => {
                        const copy = [...planExercises];
                        const val = e.target.value;
                        copy[idx].muscleGroup = val;
                        copy[idx].exerciseType = val === 'Cardio' ? 'Cardio' : 'Strength';
                        if (val === 'Cardio') {
                          copy[idx].targetSets = 1;
                          copy[idx].restSeconds = 0;
                        } else if (copy[idx].restSeconds < 120) {
                          copy[idx].restSeconds = 120;
                        }
                        setPlanExercises(copy);
                      }}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1.5 text-xs text-white"
                    >
                      {MUSCLE_GROUPS.map((mg) => (
                        <option key={mg} value={mg}>
                          {translateMuscleGroup(mg)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-3 relative">
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={ex.targetSets}
                      onChange={(e) => {
                        const copy = [...planExercises];
                        copy[idx].targetSets = Math.min(15, Math.max(1, Number(e.target.value)));
                        setPlanExercises(copy);
                      }}
                      className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-2 pr-8 py-1.5 text-xs text-center text-white"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-zinc-500">
                      {isEn ? 'sets' : 'ser.'}
                    </span>
                  </div>

                  <div className="col-span-4 relative">
                    <input
                      type="number"
                      step={15}
                      min={120}
                      max={3600}
                      value={ex.restSeconds}
                      onBlur={() => {
                        if (ex.restSeconds < 120) {
                          const copy = [...planExercises];
                          copy[idx].restSeconds = 120;
                          setPlanExercises(copy);
                        }
                      }}
                      onChange={(e) => {
                        const copy = [...planExercises];
                        copy[idx].restSeconds = Math.min(3600, Math.max(0, Number(e.target.value)));
                        setPlanExercises(copy);
                      }}
                      className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-2 pr-8 py-1.5 text-xs text-center text-white"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-zinc-500">
                      {isEn ? 'sec' : 'sek.'}
                    </span>
                  </div>
                </div>
              )}

              <input
                type="text"
                maxLength={100}
                value={ex.notes}
                onChange={(e) => {
                  const copy = [...planExercises];
                  copy[idx].notes = e.target.value;
                  setPlanExercises(copy);
                }}
                placeholder={t.optionalNotePlaceholder}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-300 placeholder:text-zinc-500 focus:outline-none focus:border-sky-500"
              />
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={() =>
            setPlanExercises([
              ...planExercises,
              {
                exerciseName: '',
                muscleGroup: 'Klatka',
                exerciseType: 'Strength',
                targetSets: 3,
                restSeconds: 120,
                cardioIncline: 7,
                cardioDistanceKm: 2.5,
                notes: '',
              },
            ])
          }
          className="text-xs text-sky-400 hover:underline font-semibold"
        >
          {t.addExerciseBtn}
        </button>

        <div className="flex gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-2.5 py-1.5 text-xs text-zinc-400 hover:text-white"
            >
              {t.cancel}
            </button>
          )}
          <button
            type="submit"
            className="bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-xs px-4 py-1.5 rounded-xl"
          >
            {submitLabel}
          </button>
        </div>
      </div>
    </form>
  );

  // --- WIDOK AKTYWNEGO TRENINGU LUB EDYCJI ---
  if (currentSession) {
    return (
      <div className="space-y-4 pb-28">
        <div className="sticky top-[57px] z-20 bg-zinc-950/95 backdrop-blur border-b border-zinc-800 -mx-4 px-4 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-white truncate">
                {currentSession.name}
              </h2>
              {isHistoryEditMode && (
                <span className="text-[10px] font-bold uppercase bg-sky-500/20 text-sky-400 px-2 py-0.5 rounded-md shrink-0">
                  Edit
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5 text-xs text-zinc-400 mt-0.5">
              {isHistoryEditMode ? (
                <span>
                  {new Date(currentSession.startedAt).toLocaleDateString(
                    isEn ? 'en-CA' : 'pl-PL'
                  )}
                </span>
              ) : (
                <span>{formatTime(elapsedWorkoutSeconds)}</span>
              )}
              <span>•</span>
              <span>{currentSession.totalVolumeKg} kg</span>
            </div>
          </div>

          <div className="shrink-0">
            {isHistoryEditMode ? (
              <button
                onClick={async () => {
                  setEditingHistorySession(null);
                  setEditingSetsExercises({});
                  await loadHistoryData();
                }}
                className="bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-xs px-3.5 py-2 rounded-xl transition"
              >
                {t.finishEditBtn}
              </button>
            ) : (
              <button
                onClick={handleFinishClick}
                className="bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-xs sm:text-sm px-3.5 py-2 rounded-xl shadow-lg shadow-sky-500/10 transition"
              >
                {t.finishWorkoutBtn}
              </button>
            )}
          </div>
        </div>

        {!isHistoryEditMode && unfinishedWarningCount !== null && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-zinc-900 border border-sky-500/60 rounded-2xl p-5 max-w-sm w-full shadow-2xl space-y-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-6 h-6 text-sky-400 shrink-0 mt-0.5" />
                <div className="text-xs text-zinc-200 space-y-1.5">
                  <p className="font-bold text-sm text-white">
                    {isEn
                      ? `${unfinishedWarningCount} uncompleted sets`
                      : `Nieukończone serie: ${unfinishedWarningCount}`}
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUnfinishedWarningCount(null)}
                  className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold rounded-xl"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={confirmFinishWorkout}
                  className="px-4 py-2 bg-sky-500 hover:bg-sky-400 text-zinc-950 text-xs font-bold rounded-xl"
                >
                  {t.finishWorkoutBtn}
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-950/60 border border-red-800 text-red-200 text-xs rounded-xl p-3">
            {error}
          </div>
        )}

        {currentSession.exercises.map((exercise) => {
          const isCardio =
            exercise.exerciseType === 'Cardio' || exercise.muscleGroup === 'Cardio';
          const isEditingSets = !!editingSetsExercises[exercise.exerciseName];
          const trimmedNote = exercise.notes?.trim() ?? '';
          const hasRestOrNotes =
            (!isHistoryEditMode && exercise.restSeconds > 0) || Boolean(trimmedNote);
          const reachedMaxSets = exercise.sets.length >= 15;

          return (
            <div
              key={exercise.exerciseName}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3 overflow-hidden"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-sky-400 text-base break-words [overflow-wrap:anywhere]">
                      {exercise.exerciseName}
                    </h3>
                    <span className="text-[11px] font-semibold bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-md shrink-0">
                      {translateMuscleGroup(exercise.muscleGroup)}
                    </span>
                  </div>

                  {hasRestOrNotes && (
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      {!isHistoryEditMode && exercise.restSeconds > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs bg-sky-500/15 text-sky-400 px-2 py-0.5 rounded-md font-medium shrink-0">
                          <Timer className="w-3 h-3" />
                          {Math.round(exercise.restSeconds / 60)} min ({exercise.restSeconds}s)
                        </span>
                      )}
                      {trimmedNote && (
                        <span className="text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 px-2 py-0.5 rounded-md break-words [overflow-wrap:anywhere]">
                          {trimmedNote}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setEditingSetsExercises((prev) => ({
                      ...prev,
                      [exercise.exerciseName]: !prev[exercise.exerciseName],
                    }))
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 transition ${
                    isEditingSets
                      ? 'bg-sky-500 text-zinc-950'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
                  }`}
                >
                  {isEditingSets ? t.doneBtn : t.editSetsBtn}
                </button>
              </div>

              {isEditingSets && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleRemoveExerciseFromSession(exercise.exerciseName)}
                    className="inline-flex items-center gap-1 text-[11px] text-red-400 hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t.deletePlan}
                  </button>
                </div>
              )}

              {isCardio ? (
                <div className="grid grid-cols-12 gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 px-1 pt-1 whitespace-nowrap">
                  <div className="col-span-1" />
                  <div className="col-span-3 text-center">
                    {isEn ? 'Time (m)' : 'Czas (m)'}
                  </div>
                  <div className="col-span-3 text-center">
                    {isEn ? 'Incl. %' : 'Nachyl. %'}
                  </div>
                  <div className="col-span-3 text-center">
                    {isEn ? 'Dist. (km)' : 'Dyst. (km)'}
                  </div>
                  <div className="col-span-2" />
                </div>
              ) : (
                <div className="grid grid-cols-12 gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 px-1 pt-1 whitespace-nowrap">
                  <div className="col-span-1" />
                  <div className="col-span-4 text-center">{t.prevCol}</div>
                  <div className="col-span-2 text-center">{t.repsCol}</div>
                  <div className="col-span-3 text-center">{t.weightCol}</div>
                  <div className="col-span-2" />
                </div>
              )}

              <div className="space-y-1.5">
                {exercise.sets.map((set) => (
                  <SetRow
                    key={set.id}
                    set={set}
                    isCardio={isCardio}
                    distanceValue={cardioDistances[set.id] ?? ''}
                    onChangeDistance={(val) =>
                      setCardioDistances((prev) => ({ ...prev, [set.id]: val }))
                    }
                    isEditing={isEditingSets}
                    isHistoryEdit={isHistoryEditMode}
                    onToggle={(w, r) =>
                      handleToggleOrSaveSet(
                        set,
                        w,
                        r,
                        exercise.restSeconds,
                        exercise.exerciseName
                      )
                    }
                    onDelete={() => handleDeleteSet(set.id, exercise.exerciseName)}
                  />
                ))}
              </div>

              <button
                disabled={reachedMaxSets}
                onClick={() =>
                  handleAddSet(
                    exercise.exerciseName,
                    exercise.restSeconds,
                    exercise.muscleGroup,
                    exercise.exerciseType
                  )
                }
                className="w-full py-2 bg-zinc-950 hover:bg-zinc-800 disabled:opacity-40 border border-zinc-800 rounded-xl text-xs font-semibold text-zinc-300 flex items-center justify-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.addSetBtn}
              </button>
            </div>
          );
        })}

        {showAddExerciseForm ? (
          <form
            onSubmit={handleAddNewExerciseToSession}
            className="bg-zinc-900 border border-sky-500/40 rounded-2xl p-4 space-y-3"
          >
            <h3 className="text-xs font-bold text-sky-400">{t.addExerciseDuringBtn}</h3>
            <div className="grid grid-cols-12 gap-2">
              <input
                type="text"
                maxLength={40}
                value={newExerciseForm.exerciseName}
                onChange={(e) =>
                  setNewExerciseForm({ ...newExerciseForm, exerciseName: e.target.value })
                }
                placeholder={t.exerciseNamePlaceholder}
                className="col-span-7 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
              />
              <select
                value={newExerciseForm.muscleGroup}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewExerciseForm({
                    ...newExerciseForm,
                    muscleGroup: val,
                    exerciseType: val === 'Cardio' ? 'Cardio' : 'Strength',
                    restSeconds: val === 'Cardio' ? 0 : 120,
                  });
                }}
                className="col-span-5 bg-zinc-950 border border-zinc-800 rounded-xl px-2 py-2 text-xs text-white"
              >
                {MUSCLE_GROUPS.map((mg) => (
                  <option key={mg} value={mg}>
                    {translateMuscleGroup(mg)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddExerciseForm(false)}
                className="text-xs text-zinc-400 hover:text-white px-3 py-1.5"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-xs px-4 py-1.5 rounded-xl"
              >
                {t.addExerciseDuringBtn}
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowAddExerciseForm(true)}
            className="w-full py-3 bg-zinc-900 hover:bg-zinc-800 border border-dashed border-sky-500/40 rounded-2xl text-xs font-bold text-sky-400 flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            {t.addExerciseDuringBtn}
          </button>
        )}

        {!isHistoryEditMode && restRemaining > 0 && (
          <div className="fixed bottom-20 left-4 right-4 max-w-xl mx-auto z-30 bg-zinc-900 border border-sky-500/50 shadow-2xl rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-400 flex items-center justify-center font-mono font-bold text-sm shrink-0">
                {formatTime(restRemaining)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{restExerciseName}</p>
                <div className="w-32 h-1.5 bg-zinc-800 rounded-full overflow-hidden mt-1">
                  <div
                    className="h-full bg-sky-400 transition-all duration-300"
                    style={{
                      width: `${restTotal > 0 ? (restRemaining / restTotal) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => adjustRestTimer(-15)}
                className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold rounded-lg text-zinc-200"
              >
                -15s
              </button>
              <button
                onClick={() => adjustRestTimer(15)}
                className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold rounded-lg text-zinc-200"
              >
                +15s
              </button>
              <button
                onClick={() => {
                  restEndTimeRef.current = null;
                  setRestRemaining(0);
                }}
                className="p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- WIDOK PLANÓW I HISTORII ---
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          {subView === 'history' ? (
            <>
              <History className="w-5 h-5 text-sky-400" />
              {t.workoutHistoryTitle}
            </>
          ) : (
            <>
              <Dumbbell className="w-5 h-5 text-sky-400" />
              {t.workoutPlansTitle}
            </>
          )}
        </h2>

        {subView === 'plans' && templates.length > 0 && (
          <button
            type="button"
            onClick={() => setManagePlansMode(!managePlansMode)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              managePlansMode
                ? 'bg-sky-500 text-zinc-950'
                : 'bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
            <span>{managePlansMode ? t.doneBtn : t.orderBtn}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {subView === 'history' ? (
          <button
            type="button"
            onClick={() => {
              setSubView('plans');
              setSelectedHistoryDate(null);
            }}
            className="flex items-center justify-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-semibold text-xs py-2.5 rounded-xl transition"
          >
            <ArrowLeft className="w-4 h-4 text-sky-400" />
            {t.workoutPlansTitle}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSubView('history')}
            className="flex items-center justify-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-semibold text-xs py-2.5 rounded-xl transition"
          >
            <History className="w-4 h-4 text-sky-400" />
            {t.historyBtn}
          </button>
        )}

        {subView === 'plans' ? (
          <button
            type="button"
            onClick={openNewPlanForm}
            className="flex items-center justify-center gap-1.5 bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-xs py-2.5 rounded-xl transition"
          >
            <Plus className="w-4 h-4" />
            {t.newPlanBtn}
          </button>
        ) : (
          <div />
        )}
      </div>

      {subView === 'history' ? (
        <>
          {confirmDeleteSession && (
            <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-zinc-900 border border-red-600/60 rounded-2xl p-5 max-w-sm w-full shadow-2xl space-y-4">
                <p className="font-bold text-sm text-white break-words">
                  {confirmDeleteSession.name}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setConfirmDeleteSession(null)}
                    className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold rounded-xl"
                  >
                    {t.cancel}
                  </button>
                  <button
                    onClick={async () => {
                      await api.deleteWorkoutSession(confirmDeleteSession.id);
                      setConfirmDeleteSession(null);
                      await loadHistoryData();
                    }}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-xl"
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
            <UnifiedCalendar
              year={histYear}
              month={histMonth}
              onChangeYear={(yr) => {
                setHistYear(yr);
                setSelectedHistoryDate(null);
              }}
              onChangeMonth={(m) => {
                setHistMonth(m);
                setSelectedHistoryDate(null);
              }}
              selectedDate={selectedHistoryDate}
              onSelectDate={(iso) =>
                setSelectedHistoryDate(selectedHistoryDate === iso ? null : iso)
              }
              getDayVariant={(iso) => (workoutDates.has(iso) ? 'trained' : 'empty')}
              legend={[
                { label: t.today, className: 'ring-1 ring-sky-400' },
                {
                  label: t.navWorkout,
                  className: 'bg-emerald-500/40 border border-emerald-500',
                },
              ]}
            />
          </div>

          {loading ? (
            <div className="text-center py-8 text-zinc-500 text-sm">...</div>
          ) : filteredHistorySessions.length === 0 ? (
            <div className="bg-zinc-900/50 border border-dashed border-zinc-800 rounded-2xl p-6 text-center text-sm text-zinc-500">
              —
            </div>
          ) : (
            <div className="space-y-3">
              {filteredHistorySessions.map((session) => {
                const isExpanded =
                  expandedHistoryId === session.id || selectedHistoryDate !== null;
                const durationMins =
                  session.finishedAt && session.startedAt
                    ? Math.max(
                        1,
                        Math.round(
                          (parseUtcTimestamp(session.finishedAt) -
                            parseUtcTimestamp(session.startedAt)) /
                            60000
                        )
                      )
                    : null;

                return (
                  <div
                    key={session.id}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3 overflow-hidden"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        onClick={() => setExpandedHistoryId(isExpanded ? null : session.id)}
                        className="cursor-pointer flex-1 min-w-0"
                      >
                        <div className="flex items-center gap-1.5">
                          <p className="text-base font-bold text-white truncate">
                            {session.name}
                          </p>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          {new Date(session.startedAt).toLocaleDateString(
                            isEn ? 'en-CA' : 'pl-PL'
                          )}
                          {durationMins !== null ? ` • ${durationMins} min` : ''}
                        </p>
                      </div>

                      <span className="text-xs font-bold text-sky-400 bg-sky-500/15 px-2.5 py-1 rounded-lg shrink-0">
                        {session.totalVolumeKg} kg
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSetsExercises({});
                          setEditingHistorySession(session);
                        }}
                        className="flex items-center justify-center gap-1.5 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-semibold text-xs py-2 rounded-xl"
                      >
                        <Pencil className="w-3.5 h-3.5 text-sky-400" />
                        {t.editPlan}
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSession(session)}
                        className="flex items-center justify-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 font-semibold text-xs py-2 rounded-xl"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t.deletePlan}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="bg-zinc-950/80 border border-zinc-800/70 rounded-xl p-3 space-y-3 text-xs overflow-hidden">
                        {session.exercises.map((ex) => {
                          const completedSets = ex.sets.filter((s) => s.isCompleted);
                          const isCardio =
                            ex.exerciseType === 'Cardio' || ex.muscleGroup === 'Cardio';

                          return (
                            <div key={ex.exerciseName} className="space-y-1.5">
                              <p className="font-semibold text-sky-400 break-words">
                                {ex.exerciseName}
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {completedSets.map((s) => (
                                  <div
                                    key={s.id}
                                    className="bg-zinc-900 border border-zinc-800 px-2.5 py-1.5 rounded-lg flex justify-between text-zinc-300"
                                  >
                                    <span className="text-zinc-500">#{s.setNumber}</span>
                                    <span className="font-semibold">
                                      {isCardio
                                        ? `${s.reps} min @ ${s.weightKg}%`
                                        : `${s.reps} × ${s.weightKg} kg`}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          {confirmDeleteTemplate && (
            <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-zinc-900 border border-red-600/60 rounded-2xl p-5 max-w-sm w-full shadow-2xl space-y-4">
                <p className="font-bold text-sm text-white break-words">
                  {confirmDeleteTemplate.name}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setConfirmDeleteTemplate(null)}
                    className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold rounded-xl"
                  >
                    {t.cancel}
                  </button>
                  <button
                    onClick={async () => {
                      await api.deleteWorkoutTemplate(confirmDeleteTemplate.id);
                      setConfirmDeleteTemplate(null);
                      await loadPlansAndActive();
                    }}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-xl"
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>
          )}

          {showNewPlanForm && (
            <div className="bg-zinc-900 border border-sky-500/30 rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-sky-400">{t.newPlanBtn}</h3>
              {renderPlanFieldsForm(t.savePlanBtn, () => {
                setShowNewPlanForm(false);
                setPlanFormError(null);
              })}
            </div>
          )}

          {loading ? (
            <div className="text-center py-8 text-zinc-500 text-sm">...</div>
          ) : templates.length === 0 ? (
            <div className="bg-zinc-900/50 border border-dashed border-zinc-800 rounded-2xl p-6 text-center text-sm text-zinc-500">
              —
            </div>
          ) : (
            <div className="space-y-3">
              {templates.map((tpl, idx) => {
                const isExpanded = expandedTemplateId === tpl.id;
                const isEditingThisCard = editingTemplateId === tpl.id;

                return (
                  <div
                    key={tpl.id}
                    className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3 overflow-hidden"
                  >
                    <div className="min-w-0">
                      <h3 className="font-bold text-white text-base break-words">{tpl.name}</h3>
                      <p className="text-xs text-zinc-400 mt-1 line-clamp-2 break-words">
                        {tpl.exercises.map((e) => e.exerciseName).join(' • ')}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTemplateId(null);
                          setPlanFormError(null);
                          setExpandedTemplateId(isExpanded ? null : tpl.id);
                        }}
                        className="flex items-center justify-center gap-1.5 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-semibold text-xs py-2 rounded-xl transition"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-4 h-4 text-sky-400" />
                            {t.hideExercises}
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-4 h-4 text-sky-400" />
                            {t.exercisesCount} ({tpl.exercises.length})
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleInlineEditPlan(tpl)}
                        className={`flex items-center justify-center gap-1.5 border font-semibold text-xs py-2 rounded-xl transition ${
                          isEditingThisCard
                            ? 'bg-sky-500/20 border-sky-500 text-sky-300'
                            : 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800 text-zinc-200'
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5 text-sky-400" />
                        {isEditingThisCard ? t.cancel : t.editPlan}
                      </button>
                    </div>

                    {managePlansMode && (
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-800">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveTemplate(idx, -1)}
                            className="p-2 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 rounded-xl text-zinc-200"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === templates.length - 1}
                            onClick={() => moveTemplate(idx, 1)}
                            className="p-2 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 rounded-xl text-zinc-200"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTemplate(tpl)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-400 font-semibold text-xs rounded-xl"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {t.deletePlan}
                        </button>
                      </div>
                    )}

                    {isExpanded && (
                      <div className="bg-zinc-950/80 border border-zinc-800/80 rounded-xl p-3 divide-y divide-zinc-800/60 text-xs overflow-hidden">
                        {tpl.exercises.map((ex) => (
                          <div key={ex.id} className="py-2 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="font-semibold text-zinc-200 break-words">
                                  {ex.exerciseName}
                                </span>
                                <span className="ml-2 text-[10px] bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded">
                                  {translateMuscleGroup(ex.muscleGroup)}
                                </span>
                              </div>
                              <span className="text-zinc-400 shrink-0">
                                {ex.exerciseType === 'Cardio'
                                  ? 'Cardio'
                                  : `${ex.targetSets} ${isEn ? 'sets' : 'ser.'} • ${
                                      ex.restSeconds
                                    }s`}
                              </span>
                            </div>
                            {ex.notes && (
                              <p className="text-[11px] text-zinc-400 break-words">{ex.notes}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {isEditingThisCard && (
                      <div className="bg-zinc-950/80 border border-sky-500/40 rounded-xl p-3 pt-3">
                        {renderPlanFieldsForm(t.updatePlanBtn)}
                      </div>
                    )}

                    <button
                      onClick={() => handleStartTemplate(tpl.id)}
                      className="w-full flex items-center justify-center gap-2 bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-sm py-2.5 rounded-xl transition"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      {t.startWorkoutBtn}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SetRow({
  set,
  isCardio,
  distanceValue,
  onChangeDistance,
  isEditing,
  isHistoryEdit,
  onToggle,
  onDelete,
}: {
  set: SetLog;
  isCardio: boolean;
  distanceValue: string;
  onChangeDistance: (val: string) => void;
  isEditing: boolean;
  isHistoryEdit: boolean;
  onToggle: (weightKg: number, reps: number) => void;
  onDelete: () => void;
}) {
  const [weight, setWeight] = useState<string>(set.weightKg ? String(set.weightKg) : '');
  const [reps, setReps] = useState<string>(set.reps ? String(set.reps) : '');
  const [savedFlash, setSavedFlash] = useState(false);

  return (
    <div
      className={`grid grid-cols-12 gap-1.5 items-center rounded-xl px-1 py-1.5 transition ${
        set.isCompleted ? 'bg-sky-950/40' : 'bg-zinc-950/60'
      }`}
    >
      <div className="col-span-1 text-center text-xs font-bold text-zinc-300">
        {set.setNumber}
      </div>

      {isCardio ? (
        <>
          <div className="col-span-3">
            <input
              type="number"
              min={0}
              max={250}
              value={reps}
              onChange={(e) => setReps(e.target.value)}
              placeholder="20"
              className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-center text-sm font-semibold text-white focus:outline-none focus:border-sky-500"
            />
          </div>
          <div className="col-span-3">
            <input
              type="number"
              step="0.5"
              min={0}
              max={30}
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="7"
              className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-center text-sm font-semibold text-white focus:outline-none focus:border-sky-500"
            />
          </div>
          <div className="col-span-3">
            <input
              type="number"
              step="0.1"
              min={0}
              max={100}
              value={distanceValue}
              onChange={(e) => onChangeDistance(e.target.value)}
              placeholder="2.5"
              className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-center text-sm font-semibold text-white focus:outline-none focus:border-sky-500"
            />
          </div>
        </>
      ) : (
        <>
          <div className="col-span-4 text-center text-xs text-zinc-400 truncate">
            {set.previousPerformance ?? '—'}
          </div>
          <div className="col-span-2">
            <input
              type="number"
              min={0}
              max={250}
              value={reps}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '') {
                  setReps('');
                  return;
                }
                const num = Math.min(250, Math.max(0, Number(val)));
                setReps(String(num));
              }}
              placeholder="0"
              className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-center text-sm font-semibold text-white focus:outline-none focus:border-sky-500"
            />
          </div>
          <div className="col-span-3">
            <input
              type="number"
              step="0.5"
              min={0}
              max={1000}
              value={weight}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '') {
                  setWeight('');
                  return;
                }
                const num = Math.min(1000, Math.max(0, Number(val)));
                setWeight(String(num));
              }}
              placeholder="0"
              className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-center text-sm font-semibold text-white focus:outline-none focus:border-sky-500"
            />
          </div>
        </>
      )}

      <div className="col-span-2 flex justify-center">
        {isEditing ? (
          <button
            type="button"
            onClick={onDelete}
            className="w-8 h-8 rounded-lg bg-red-500/20 hover:bg-red-500 text-red-400 hover:text-white flex items-center justify-center transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              onToggle(Number(weight) || 0, Number(reps) || 0);
              if (isHistoryEdit) {
                setSavedFlash(true);
                setTimeout(() => setSavedFlash(false), 1200);
              }
            }}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
              savedFlash
                ? 'bg-sky-300 text-zinc-950'
                : set.isCompleted
                ? 'bg-sky-500 text-zinc-950 shadow-md shadow-sky-500/20'
                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-400'
            }`}
          >
            <Check className="w-4 h-4 stroke-[3]" />
          </button>
        )}
      </div>
    </div>
  );
}