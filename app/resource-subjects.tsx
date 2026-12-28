'use client';
import { useState } from 'react';
import { Data } from '@/lib/lms/types';
import { SubjectCard } from './subject-card';
import { SubjectArt } from './subject-art';
export function ResourceSubjects({
  data,
  title,
  onSelect,
  user,
}: {
  data: Data;
  title: string;
  onSelect: (id: string) => void;
  user?: import('@/lib/lms/types').Row;
}) {
  if (user?.role === 'HOD') {
    const departmentId = user.departmentId;
    const department = data.departments.find((d) => d.id === departmentId);
    const assignedOfferings = data.offerings.filter(
      (o) => o.teacherId === user.id || (!!o.coTeacherId && o.coTeacherId === user.id),
    );
    return (
      <HodResourceHierarchy
        data={data}
        department={department}
        offerings={assignedOfferings}
        title={title}
        onSelect={onSelect}
        user={user}
      />
    );
  }
  return (
    <section>
      <h1>{title}</h1>
      <p>
        Select a subject to open its records. Resources stay grouped under the selected subject.
      </p>
      <div className="subjects-grid full-grid">
        {data.offerings.map((o, index) => (
          <SubjectCard
            key={o.id}
            offering={o}
            data={data}
            index={index}
            onSelect={() => onSelect(o.id)}
          />
        ))}
      </div>
      {!data.offerings.length && <p className="panel">No enrolled subjects available.</p>}
    </section>
  );
}

function HodResourceHierarchy({
  data,
  department,
  offerings,
  title,
  onSelect,
  user,
}: {
  data: Data;
  department: import('@/lib/lms/types').Row | undefined;
  offerings: import('@/lib/lms/types').Row[];
  title: string;
  onSelect: (id: string) => void;
  user: import('@/lib/lms/types').Row;
}) {
  const [programId, setProgram] = useState('');
  const [semester, setSemester] = useState('');
  const [sessionId, setSession] = useState('');
  const [batchId, setBatch] = useState('');
  const departmentBatches = data.batches.filter((b) => b.departmentId === department?.id);
  const programs = data.programs.filter(
    (p) => p.departmentId === department?.id && departmentBatches.some((b) => b.programId === p.id),
  );
  const programBatches = departmentBatches.filter((b) => b.programId === programId);
  const semesters = [...new Set(programBatches.map((b) => String(b.semester)))].sort(
    (a, b) => Number(a) - Number(b),
  );
  const semesterBatches = programBatches.filter((b) => String(b.semester) === semester);
  const sessions = data.sessions.filter((s) => semesterBatches.some((b) => b.sessionId === s.id));
  const sessionBatches = semesterBatches.filter((b) => b.sessionId === sessionId);
  const batches = batchId ? sessionBatches.filter((b) => b.id === batchId) : [];
  const selectedOfferings = offerings.filter((o) => batches.some((b) => b.id === o.batchId));
  const box = (label: string, value: string, onClick: () => void) => (
    <button className="hierarchy-box" key={value} onClick={onClick}>
      {label}
    </button>
  );
  return (
    <>
      <h1>{title}</h1>
      <section className="academic-hierarchy">
        {!programId && (
          <section className="panel operations-panel">
            <h2>Select program</h2>
            <p>{department?.name}</p>
            <div className="hierarchy-box-grid">
              {programs.map((p) => box(p.name, p.id, () => setProgram(p.id)))}
            </div>
          </section>
        )}
        {programId && !semester && (
          <section className="panel operations-panel">
            <h2>Select semester</h2>
            <div className="hierarchy-box-grid">
              {semesters.map((value) => box(`Semester ${value}`, value, () => setSemester(value)))}
            </div>
          </section>
        )}
        {semester && !sessionId && (
          <section className="panel operations-panel">
            <h2>Select session</h2>
            <div className="hierarchy-box-grid">
              {sessions.map((s) => box(s.name, s.id, () => setSession(s.id)))}
            </div>
          </section>
        )}
        {sessionId && !batchId && (
          <section className="panel operations-panel">
            <h2>Select batch</h2>
            <div className="hierarchy-box-grid">
              {sessionBatches.map((b) => box(b.name, b.id, () => setBatch(b.id)))}
            </div>
          </section>
        )}
        {batchId && (
          <section className="panel operations-panel">
            <h2>Select subject</h2>
            <div className="subjects-grid full-grid">
              {selectedOfferings.map((o, index) => (
                <SubjectCard
                  key={o.id}
                  offering={o}
                  data={data}
                  index={index}
                  onSelect={() => onSelect(o.id)}
                />
              ))}
            </div>
          </section>
        )}
      </section>
    </>
  );
}

export function AdminResourceSubjects({
  data,
  title,
  onSelect,
  user,
}: {
  data: Data;
  title: string;
  onSelect: (id: string) => void;
  user?: import('@/lib/lms/types').Row;
}) {
  const [departmentId, setDepartment] = useState(user?.role === 'HOD' ? user.departmentId || '' : '');
  const [programId, setProgram] = useState('');
  const [semester, setSemester] = useState('');
  const [sessionId, setSession] = useState('');
  const [batchId, setBatch] = useState('');
  const skipDepartment = user?.role === 'HOD';
  const departmentBatches = data.batches.filter(
    (b) => (!departmentId || b.departmentId === departmentId),
  );
  const programs = data.programs.filter(
    (p) => p.departmentId === departmentId && departmentBatches.some((b) => b.programId === p.id),
  );
  const programBatches = departmentBatches.filter((b) => b.programId === programId);
  const semesters = [...new Set(programBatches.map((b) => String(b.semester)))].sort(
    (a, b) => Number(a) - Number(b),
  );
  const semesterBatches = programBatches.filter((b) => String(b.semester) === semester);
  const sessions = data.sessions.filter((s) =>
    semesterBatches.some((b) => b.sessionId === s.id),
  );
  const sessionBatches = semesterBatches.filter((b) => b.sessionId === sessionId);
  const batches = batchId ? sessionBatches.filter((b) => b.id === batchId) : [];
  const offerings = data.offerings.filter(
    (o) =>
      batches.some((b) => b.id === o.batchId) &&
      (user?.role !== 'HOD' ||
        o.teacherId === user.id ||
        (!!o.coTeacherId && o.coTeacherId === user.id)),
  );
  const resetAfterDepartment = () => {
    setProgram('');
    setSemester('');
    setSession('');
    setBatch('');
  };
  const box = (label: string, value: string, onClick: () => void) => (
    <button className="hierarchy-box" key={value} onClick={onClick}>
      {label}
    </button>
  );
  return (
    <>
      <h1>{title}</h1>
      <section className="academic-hierarchy">
        {!skipDepartment && !departmentId && (
          <section className="panel operations-panel">
            <h2>Select department</h2>
            <div className="hierarchy-box-grid">
              {data.departments.map((d) =>
                box(d.name, d.id, () => {
                  setDepartment(d.id);
                  resetAfterDepartment();
                }),
              )}
            </div>
          </section>
        )}
        {departmentId && !programId && (
          <section className="panel operations-panel">
            <h2>Select program</h2>
            <div className="hierarchy-box-grid">
              {programs.map((p) => box(p.name, p.id, () => setProgram(p.id)))}
            </div>
          </section>
        )}
        {programId && !semester && (
          <section className="panel operations-panel">
            <h2>Select semester</h2>
            <div className="hierarchy-box-grid">
              {semesters.map((value) => box(`Semester ${value}`, value, () => setSemester(value)))}
            </div>
          </section>
        )}
        {semester && !sessionId && (
          <section className="panel operations-panel">
            <h2>Select session</h2>
            <div className="hierarchy-box-grid">
              {sessions.map((s) => box(s.name, s.id, () => setSession(s.id)))}
            </div>
          </section>
        )}
        {sessionId && !batchId && (
          <section className="panel operations-panel">
            <h2>Select batch</h2>
            <div className="hierarchy-box-grid">
              {sessionBatches.map((b) => box(b.name, b.id, () => setBatch(b.id)))}
            </div>
          </section>
        )}
        {batchId && (
          <section className="panel operations-panel">
            <h2>Select subject</h2>
            <div className="subjects-grid full-grid">
              {offerings.map((o, index) => (
                <SubjectCard
                  key={o.id}
                  offering={o}
                  data={data}
                  index={index}
                  onSelect={() => onSelect(o.id)}
                />
              ))}
            </div>
          </section>
        )}
      </section>
    </>
  );
}
