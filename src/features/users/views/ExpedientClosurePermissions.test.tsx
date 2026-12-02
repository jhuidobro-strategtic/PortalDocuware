import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import ExpedientClosurePermissions from './ExpedientClosurePermissions';
jest.mock('../../../components/common/BreadCrumb', () => () => <div />);
const request = jest.fn();
const rows = [
 {id:10,name:'Usuario de expedientes',role:'GESTOR DE DOCUMENTOS',active:true,can_close_expedients:false,protected_access:false,can_view_expedients:true},
 {id:11,name:'Superadmin',role:'SUPERADMIN',active:true,can_close_expedients:false,protected_access:true,can_view_expedients:true},
];
beforeEach(()=>{jest.clearAllMocks();global.fetch=request;});
test('permite autorizar el cierre sin enviar permisos de reapertura o eliminación',async()=>{
 request.mockImplementation((_url:string,options?:RequestInit)=>Promise.resolve({ok:true,json:async()=>options?.method==='PATCH'?{...rows[0],can_close_expedients:true}:rows}));
 render(<ExpedientClosurePermissions />);
 fireEvent.click(await screen.findByRole('checkbox',{name:'Autorizar cierre para Usuario de expedientes'}));
 fireEvent.click(screen.getByRole('button',{name:'Guardar cierre de Usuario de expedientes'}));
 await screen.findByText(/Autorización de cierre actualizada/);
 const payload=JSON.parse(request.mock.calls.find(([,init])=>init?.method==='PATCH')![1].body);
 expect(payload).toEqual({user_id:10,can_close_expedients:true});
 expect(screen.getByRole('checkbox',{name:'Autorizar cierre para Superadmin'})).toBeDisabled();
 expect(screen.getByRole('checkbox',{name:'Autorizar cierre para Superadmin'})).toBeChecked();
});
test('un fallo conserva la edición pendiente y muestra el error para reintentar',async()=>{
 request.mockImplementation((_url:string,options?:RequestInit)=>Promise.resolve({ok:options?.method!=='PATCH',json:async()=>options?.method==='PATCH'?{detail:'No autorizado'}:rows}));
 render(<ExpedientClosurePermissions />);
 fireEvent.click(await screen.findByRole('checkbox',{name:'Autorizar cierre para Usuario de expedientes'}));
 fireEvent.click(screen.getByRole('button',{name:'Guardar cierre de Usuario de expedientes'}));
 await screen.findByText('No autorizado');
 await waitFor(()=>expect(screen.getByRole('button',{name:'Guardar cierre de Usuario de expedientes'})).toBeEnabled());
});
