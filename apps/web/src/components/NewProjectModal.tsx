import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, FileText, GraduationCap, Presentation } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import type { TemplateId } from '../lib/types';
import { cn } from '../lib/utils';
import { Button, Field, Modal } from './ui';

const TEMPLATES: Array<{
  id: TemplateId;
  title: string;
  description: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'article',
    title: 'Scientific article',
    description: 'Sections, equations, booktabs tables and BibTeX.',
    icon: <FileText size={18} />,
  },
  {
    id: 'thesis',
    title: 'Course project',
    description: 'Title page, table of contents and chapters.',
    icon: <GraduationCap size={18} />,
  },
  {
    id: 'beamer',
    title: 'Presentation',
    description: 'Beamer slides with the Madrid theme.',
    icon: <Presentation size={18} />,
  },
  {
    id: 'blank',
    title: 'Blank document',
    description: 'Minimal article to start from scratch.',
    icon: <BookOpen size={18} />,
  },
];

export function NewProjectModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [template, setTemplate] = useState<TemplateId>('article');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!name.trim()) {
      toast.error('Enter a project name');
      return;
    }
    setLoading(true);
    try {
      const project = await api.projects.create({
        name: name.trim(),
        description: description.trim() || undefined,
        template,
      });
      toast.success('Project created');
      onCreated?.();
      onClose();
      setName('');
      setDescription('');
      navigate(`/projects/${project.id}`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New project"
      description="Pick a template — you can change everything later."
      width="max-w-2xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={loading} onClick={submit}>
            Create project
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Field label="Project name">
          <input
            className="field"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Course project report"
            maxLength={80}
            autoFocus
          />
        </Field>
        <Field label="Description" hint="Optional, shown on the dashboard card.">
          <textarea
            className="field min-h-[70px] resize-none"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Wave optics laboratory report"
            maxLength={500}
          />
        </Field>

        <div>
          <span className="label">Template</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {TEMPLATES.map((item) => (
              <button
                key={item.id}
                onClick={() => setTemplate(item.id)}
                className={cn(
                  'flex items-start gap-3 rounded-xl border p-3.5 text-left transition',
                  template === item.id
                    ? 'border-accent-500/50 bg-accent-500/[0.07]'
                    : 'border-white/10 bg-white/[0.02] hover:border-white/20',
                )}
              >
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                    template === item.id ? 'bg-accent-500/15 text-accent-300' : 'bg-white/5 text-ink-300',
                  )}
                >
                  {item.icon}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-white">{item.title}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-ink-400">{item.description}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
