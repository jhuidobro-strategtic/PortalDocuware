import { canVisit } from './portal-access';
jest.mock('axios',()=>({}));
test('el gestor de cierre accede a Usuarios pero no a Roles ni al orden documental',()=>{
 sessionStorage.setItem('authUser',JSON.stringify({data:{effectivePermissions:['expedients.manage_closure']}}));
 expect(canVisit('/users')).toBe(true);
 expect(canVisit('/users/roles')).toBe(false);
 expect(canVisit('/users/document-order')).toBe(false);
 sessionStorage.clear();
});
