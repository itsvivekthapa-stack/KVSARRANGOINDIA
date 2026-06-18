import { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Search, Loader2 } from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useTimetableSync } from "@/hooks/useTimetableSync";
import { logActivity } from "@/lib/activity";
import { searchCandidates } from "@/lib/fuzzy";

interface TeacherRow {
  id: string;
  version_id: string;
  honorific: string | null;
  name: string;
  designation: string | null;
  schedule: any;
}

const HONORIFICS = ["MR", "MRS", "MS", "DR", "SHRI", "SMT"];

function periodsInWeek(schedule: any): number {
  let n = 0;
  if (!schedule) return 0;
  Object.values(schedule).forEach((day: any) => {
    Object.values(day ?? {}).forEach((cell: any) => {
      if (cell && String(cell).trim()) n++;
    });
  });
  return n;
}

export default function Teachers() {
  useDocumentTitle("Manage Teachers");
  useTimetableSync();
  const { isSuperAdmin } = useAuth();

  const [versionId, setVersionId] = useState<string | null>(null);
  const [versionLabel, setVersionLabel] = useState<string | null>(null);
  const [rows, setRows] = useState<TeacherRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  const [editing, setEditing] = useState<TeacherRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<TeacherRow | null>(null);

  const [form, setForm] = useState({ honorific: "MR", name: "", designation: "" });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data: ver } = await supabase
      .from("timetable_versions")
      .select("id,label")
      .eq("is_active", true)
      .maybeSingle();
    if (!ver) {
      setVersionId(null);
      setVersionLabel(null);
      setRows([]);
      setLoading(false);
      return;
    }
    setVersionId(ver.id);
    setVersionLabel(ver.label);
    const { data } = await supabase
      .from("teachers")
      .select("id,version_id,honorific,name,designation,schedule")
      .eq("version_id", ver.id)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    setRows((data ?? []) as TeacherRow[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(
    () => searchCandidates(query, rows, (t) => `${t.honorific ?? ""} ${t.name} ${t.designation ?? ""}`),
    [query, rows],
  );

  const startAdd = () => {
    setForm({ honorific: "MR", name: "", designation: "" });
    setAdding(true);
  };
  const startEdit = (t: TeacherRow) => {
    setForm({ honorific: t.honorific ?? "MR", name: t.name, designation: t.designation ?? "" });
    setEditing(t);
  };

  const save = async () => {
    if (!form.name.trim()) { toast({ title: "Name required", variant: "destructive" }); return; }
    setSaving(true);
    try {
      if (editing) {
        const { error } = await supabase.from("teachers").update({
          honorific: form.honorific || null,
          name: form.name.trim().toUpperCase(),
          designation: form.designation.trim() || null,
        }).eq("id", editing.id);
        if (error) throw error;
        await logActivity("teacher.update", `Edited ${form.name}`);
        toast({ title: "Updated" });
        setEditing(null);
      } else {
        if (!versionId) { toast({ title: "No active timetable", description: "Upload a timetable first.", variant: "destructive" }); return; }
        const { error } = await supabase.from("teachers").insert({
          version_id: versionId,
          honorific: form.honorific || null,
          name: form.name.trim().toUpperCase(),
          designation: form.designation.trim() || null,
          schedule: {},
          sort_order: rows.length,
        });
        if (error) throw error;
        await logActivity("teacher.add", `Added ${form.name}`);
        toast({ title: "Added" });
        setAdding(false);
      }
      load();
    } catch (e: any) {
      toast({ title: "Failed", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const doRemove = async () => {
    if (!removing) return;
    const { error } = await supabase.from("teachers").delete().eq("id", removing.id);
    if (error) { toast({ title: "Failed", description: error.message, variant: "destructive" }); return; }
    await logActivity("teacher.remove", `Removed ${removing.name}`);
    toast({ title: "Removed" });
    setRemoving(null);
    load();
  };

  return (
    <AdminLayout>
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold">Manage Teachers</h1>
            {versionLabel && <p className="text-sm text-muted-foreground mt-1">Active timetable: <Badge variant="secondary">{versionLabel}</Badge></p>}
          </div>
          <Button onClick={startAdd} disabled={!versionId} className="gap-2">
            <Plus className="h-4 w-4" /> Add teacher
          </Button>
        </div>

        {!versionId && !loading && (
          <Card className="p-5 text-sm text-muted-foreground">
            No active timetable yet. Go to <strong>Manage Timetable</strong> to upload one.
          </Card>
        )}

        {versionId && (
          <Card className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-sm text-muted-foreground">{rows.length} teachers</div>
              <div className="relative w-full sm:w-64">
                <Search className="h-4 w-4 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-8" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            </div>
            <div className="border rounded-md overflow-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="text-left">
                    <th className="px-3 py-2 w-10">#</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Subject / Designation</th>
                    <th className="px-3 py-2 text-center">Weekly periods</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={5} className="px-3 py-6 text-center text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin inline" /> Loading…</td></tr>
                  ) : filtered.map((t, i) => (
                    <tr key={t.id} className="border-t">
                      <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{t.honorific ? `${t.honorific}. ` : ""}{t.name}</div>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{t.designation ?? "—"}</td>
                      <td className="px-3 py-2 text-center text-xs">{periodsInWeek(t.schedule)}</td>
                      <td className="px-3 py-2 text-right space-x-1">
                        <Button size="sm" variant="ghost" className="gap-1" onClick={() => startEdit(t)}>
                          <Pencil className="h-3 w-3" /> Edit
                        </Button>
                        <Button size="sm" variant="ghost" className="gap-1 text-destructive hover:text-destructive" onClick={() => setRemoving(t)}>
                          <Trash2 className="h-3 w-3" /> Remove
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        <Dialog open={adding || !!editing} onOpenChange={(o) => { if (!o) { setAdding(false); setEditing(null); } }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit teacher" : "Add teacher"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label>Honorific</Label>
                  <Select value={form.honorific} onValueChange={(v) => setForm((f) => ({ ...f, honorific: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {HONORIFICS.map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 col-span-2">
                  <Label>Name</Label>
                  <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. ABHIMANYU SINGH" />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Subject / Designation</Label>
                <Input value={form.designation} onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))} placeholder="e.g. PGT MATHS, TGT SCIENCE" />
              </div>
              {editing && (
                <p className="text-xs text-muted-foreground">
                  Renaming updates this teacher everywhere they are referenced by id — generated arrangements, schedule cells, and history will all show the new name automatically.
                </p>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setAdding(false); setEditing(null); }}>Cancel</Button>
              <Button onClick={save} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                This removes the teacher and their schedule from the active timetable.
                Past arrangements that reference them by name are kept as-is.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={doRemove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Remove</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}
