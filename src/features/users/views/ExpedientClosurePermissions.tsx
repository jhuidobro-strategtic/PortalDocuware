import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, CardBody, Container, Input, Spinner, Table } from 'reactstrap';
import BreadCrumb from '../../../components/common/BreadCrumb';
import { buildApiUrl } from '../../../helpers/api-url';
import { getApiErrorMessage } from '../../../helpers/api-error-message';
import { roleName, searchable } from './accessLabels';

interface ClosureUser {
  id: number; name: string; role: string; active: boolean; can_close_expedients: boolean;
  protected_access: boolean; can_view_expedients: boolean;
}

export default function ExpedientClosurePermissions() {
  const [rows, setRows] = useState<ClosureUser[]>([]); const [changes, setChanges] = useState<Record<number, boolean>>({});
  const [search, setSearch] = useState(''); const [loading, setLoading] = useState(true); const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError('');
    try {
      const response = await fetch(buildApiUrl('users/expedient-closure/'), { signal });
      const data = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(data)) throw new Error(getApiErrorMessage(data, 'No fue posible cargar las autorizaciones de cierre.'));
      if (!signal?.aborted) { setRows(data); setChanges({}); }
    } catch (failure) { if (!signal?.aborted) setError(failure instanceof Error ? failure.message : 'No fue posible cargar los usuarios.'); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, []);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  const save = async (row: ClosureUser) => {
    if (saving !== null || changes[row.id] === undefined) return;
    setSaving(row.id); setError(''); setNotice('');
    try {
      const response = await fetch(buildApiUrl('users/expedient-closure/'), {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: row.id, can_close_expedients: changes[row.id] }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) throw new Error(getApiErrorMessage(data, 'No fue posible guardar la autorización.'));
      setRows(previous => previous.map(item => item.id === row.id ? data : item));
      setChanges(previous => { const next = { ...previous }; delete next[row.id]; return next; });
      setNotice(`Autorización de cierre actualizada para ${row.name}. El usuario verá el cambio al recargar su vista.`);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'No fue posible guardar la autorización.'); }
    finally { setSaving(null); }
  };
  const term = searchable(search.trim());
  const visible = rows.filter(row => searchable(`${row.name} ${roleName(row.role)}`).includes(term));
  return <div className="page-content"><Container fluid><BreadCrumb title="Permisos de cierre" pageTitle="Usuarios" />
    <Card><CardBody>
      <h4>Permisos de cierre de expedientes</h4>
      <p className="text-muted">Autoriza el cierre por usuario. Esta opción no concede permisos para reabrir expedientes ni eliminar documentos y no modifica el rol.</p>
      <p className="small text-muted">Se conserva el acceso a las vistas definido en su rol. Las cuentas con autorización protegida se administran únicamente por Superadmin.</p>
      {error && <Alert color="danger" fade={false}>{error}</Alert>}{notice && <Alert color="success" fade={false}>{notice}</Alert>}
      <div className="d-flex flex-wrap gap-2 mb-3"><Input type="search" aria-label="Buscar usuario para cierre" placeholder="Buscar por nombre o rol" value={search} onChange={event => setSearch(event.target.value)} style={{ maxWidth: 400 }} />
        {!!error && <Button color="light" disabled={loading || saving !== null} onClick={() => void load()}>Reintentar</Button>}
      </div>
      {loading ? <p role="status"><Spinner size="sm" className="me-2" />Cargando autorizaciones…</p> : <Table responsive className="align-middle" style={{ minWidth: 720 }}>
        <thead><tr><th>Usuario</th><th>Rol</th><th>Cerrar expedientes</th><th>Acciones</th></tr></thead>
        <tbody>{!visible.length && <tr><td colSpan={4}>No se encontraron usuarios.</td></tr>}{visible.map(row => {
          const value = changes[row.id] ?? row.can_close_expedients;
          const dirty = value !== row.can_close_expedients;
          return <tr key={row.id}><td>{row.name}{!row.active && <small className="d-block text-muted">Cuenta inactiva</small>}</td><td>{roleName(row.role)}</td>
            <td><label className="d-flex align-items-center gap-2 mb-0"><Input type="checkbox" checked={row.protected_access || value}
              disabled={saving !== null || row.protected_access || (!row.active && !row.can_close_expedients)}
              aria-label={`Autorizar cierre para ${row.name}`} onChange={event => setChanges(previous => ({ ...previous, [row.id]: event.target.checked }))} />
              <span>{row.protected_access ? 'Autorización protegida' : value ? 'Autorizado' : 'Sin autorización'}</span></label>
              {!row.can_view_expedients && !row.protected_access && <small className="d-block text-muted mt-1">No tiene acceso de consulta a Expedientes en su rol.</small>}
            </td><td>{row.protected_access ? <small className="text-muted">Gestiona Superadmin</small> : <Button size="sm" color="primary" disabled={!dirty || saving !== null} aria-label={`Guardar cierre de ${row.name}`} onClick={() => void save(row)}>{saving === row.id ? 'Guardando…' : 'Guardar'}</Button>}</td>
          </tr>;
        })}</tbody></Table>}
    </CardBody></Card>
  </Container></div>;
}
