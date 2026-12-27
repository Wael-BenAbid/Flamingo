import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Palette, Search, type LucideIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { MODES } from '@/components/AppearanceSettings';
import { ACCENTS, useAppearance } from '@/lib/appearance';
import { cn } from '@/lib/utils';
import { prefetchPage, type NavGroup } from './navigation';

interface Command {
  id: string;
  group: string;
  label: string;
  icon: LucideIcon;
  run: () => void;
}

const simple = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Ctrl+K: go to any page, or change the theme, from the keyboard. */
export function CommandPalette({ open, onOpenChange, groups }: { open: boolean; onOpenChange: (open: boolean) => void; groups: NavGroup[] }) {
  const navigate = useNavigate();
  const change = useAppearance((s) => s.change);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (open) setSearch('');
  }, [open]);
  useEffect(() => setActive(0), [search, open]);

  const commands = useMemo<Command[]>(() => [
    ...groups.flatMap((group) => group.items.map((item) => ({
      id: item.path, group: 'Pages', label: item.label, icon: item.icon,
      run: () => navigate(item.path),
    }))),
    ...MODES.map(({ value, label, icon }) => ({ id: value, group: 'Apparence', label: `Thème ${label.toLowerCase()}`, icon, run: () => change({ mode: value }) })),
    ...ACCENTS.map(({ name, label }) => ({ id: name, group: 'Apparence', label: `Couleur ${label}`, icon: Palette, run: () => change({ accent: name }) })),
  ], [groups, navigate, change]);

  const words = simple(search).split(/\s+/).filter(Boolean);
  const found = commands.filter((command) => words.every((word) => simple(`${command.group} ${command.label}`).includes(word)));

  const run = (command?: Command) => {
    if (!command) return;
    onOpenChange(false);
    command.run();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && found.length > 0) {
      event.preventDefault();
      const next = (active + step + found.length) % found.length;
      setActive(next);
      list.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(found[active]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="top-[14%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Rechercher une page</DialogTitle>
        <div className="flex items-center gap-3 border-b border-border px-5">
          <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={found[active] ? `${id}-${found[active].id}` : undefined}
            aria-label="Rechercher une page ou un réglage"
            placeholder="Où voulez-vous aller ?"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={onKeyDown}
            className="h-16 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
          />
          <kbd className="hidden rounded-lg border border-border px-2 py-1 text-xs font-semibold text-muted-foreground sm:block">Échap</kbd>
        </div>
        <div ref={list} id={`${id}-list`} role="listbox" aria-label="Résultats" className="max-h-[min(24rem,60vh)] overflow-y-auto p-2">
          {found.map((command, i) => (
            <div key={command.id}>
              {command.group !== found[i - 1]?.group && (
                <p className="px-3 pb-1.5 pt-3 text-xs font-semibold text-muted-foreground" role="presentation">{command.group}</p>
              )}
              <div
                id={`${id}-${command.id}`}
                data-index={i}
                role="option"
                aria-selected={i === active}
                onPointerMove={() => { setActive(i); prefetchPage(command.id); }}
                onClick={() => run(command)}
                className={cn(
                  'flex h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors duration-100',
                  i === active ? 'bg-primary-soft text-primary-ink' : 'text-foreground',
                )}
              >
                <command.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                <span className="flex-1 truncate">{command.label}</span>
                {i === active && <CornerDownLeft className="h-4 w-4" aria-hidden="true" />}
              </div>
            </div>
          ))}
          {found.length === 0 && <p className="px-3 py-10 text-center text-sm text-muted-foreground">Rien ne correspond à « {search} ».</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
