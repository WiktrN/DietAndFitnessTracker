import { useEffect, useState } from 'react';
import { Refrigerator, Plus, Trash2, ArrowLeft, Loader2 } from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../utils/i18n';
import type { FridgeItem } from '../types/api';

interface FridgeDrawerProps {
  open: boolean;
  onClose: () => void;
  onItemsChanged?: (items: FridgeItem[]) => void;
}

export function FridgeDrawer({ open, onClose, onItemsChanged }: FridgeDrawerProps) {
  const [lang] = useLanguage();
  const isEn = lang === 'en';

  const [items, setItems] = useState<FridgeItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [quantityInfo, setQuantityInfo] = useState('');
  const [adding, setAdding] = useState(false);

  const loadFridge = async () => {
    try {
      setLoading(true);
      const data = await api.getFridgeItems();
      setItems(data);
      onItemsChanged?.(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadFridge();
    }
  }, [open]);

  if (!open) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    try {
      setAdding(true);
      const created = await api.addFridgeItem(
        name.trim().slice(0, 60),
        quantityInfo.trim().slice(0, 30) || undefined
      );
      const next = [created, ...items];
      setItems(next);
      onItemsChanged?.(next);
      setName('');
      setQuantityInfo('');
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (id: number) => {
    await api.deleteFridgeItem(id);
    const next = items.filter((i) => i.id !== id);
    setItems(next);
    onItemsChanged?.(next);
  };

  return (
    <div className="space-y-4 pb-10">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-semibold text-xs px-3 py-2 rounded-xl whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4 text-sky-400" />
          {isEn ? 'Back' : 'Powrót'}
        </button>

        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-1.5 truncate">
          <Refrigerator className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="truncate">
            {isEn
              ? `Fridge & pantry (${items.length})`
              : `Lodówka i spiżarnia (${items.length})`}
          </span>
        </h2>
      </div>

      <form
        onSubmit={handleAdd}
        className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3"
      >
        <p className="text-xs text-zinc-400">
          {isEn
            ? 'Add ingredients you have at home — the AI meal advisor will prioritize them.'
            : 'Dodaj produkty, które masz w domu — doradca AI wykorzysta je przy układaniu posiłków.'}
        </p>

        <div className="flex gap-2">
          <input
            type="text"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              isEn
                ? 'Item (e.g. skyr, chicken breast)...'
                : 'Produkt (np. skyr, pierś z kurczaka)...'
            }
            className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
          />
          <input
            type="text"
            maxLength={30}
            value={quantityInfo}
            onChange={(e) => setQuantityInfo(e.target.value)}
            placeholder={isEn ? 'Qty (400g)' : 'Ilość (np. 400g)'}
            className="w-24 sm:w-28 bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={adding || !name.trim()}
            className="px-3.5 py-2.5 bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-zinc-950 font-bold text-xs rounded-xl flex items-center justify-center shrink-0 transition"
            title={isEn ? 'Add item' : 'Dodaj produkt'}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </form>

      {loading ? (
        <div className="py-12 flex justify-center text-zinc-500">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="bg-zinc-900/50 border border-dashed border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500 space-y-1">
          <p className="font-semibold text-zinc-300">
            {isEn ? 'Your fridge is empty' : 'Twoja lodówka jest pusta'}
          </p>
          <p>
            {isEn
              ? 'Add ingredients above so AI can suggest meals using what you have.'
              : 'Wpisz powyżej składniki, z których AI ma proponować posiłki.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-100 truncate">{item.name}</p>
                {item.quantityInfo && (
                  <p className="text-xs text-sky-400 mt-0.5">{item.quantityInfo}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleDelete(item.id)}
                className="p-2 text-zinc-500 hover:text-red-400 rounded-xl shrink-0 transition"
                title={isEn ? 'Remove item' : 'Usuń produkt'}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}