import { useEffect, useMemo, useRef, useState } from 'react';

export type Command = {
  id: string;
  label: string;
  hint?: string;
  keywords?: string;
  run: () => void;
};

type Props = {
  commands: Command[];
  onClose: () => void;
};

export default function CommandPalette({ commands, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(command =>
      `${command.label} ${command.hint ?? ''} ${command.keywords ?? ''}`.toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive(current => Math.min(filtered.length - 1, current + 1));
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive(current => Math.max(0, current - 1));
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        const command = filtered[active];
        if (command) {
          command.run();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filtered, active, onClose]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div className="palette" role="dialog" aria-label="Командная палитра" onClick={event => event.stopPropagation()}>
        <input
          autoFocus
          value={query}
          placeholder="Команда, инструмент или раздел…"
          aria-label="Поиск команды"
          onChange={event => {
            setQuery(event.target.value);
            setActive(0);
          }}
        />
        <div className="palette-list" ref={listRef} role="listbox">
          {filtered.map((command, index) => (
            <button
              key={command.id}
              type="button"
              role="option"
              aria-selected={index === active}
              data-active={index === active}
              className={index === active ? 'active' : ''}
              onMouseEnter={() => setActive(index)}
              onClick={() => {
                command.run();
                onClose();
              }}
            >
              <span>{command.label}</span>
              {command.hint && <small>{command.hint}</small>}
            </button>
          ))}
          {filtered.length === 0 && <p className="palette-empty">Ничего не найдено — попробуйте «стена», «лист», «смета».</p>}
        </div>
        <footer>↑↓ выбор · Enter выполнить · Esc закрыть</footer>
      </div>
    </div>
  );
}