import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient()],
    }).compileComponents();
  });

  it('should render the prototype login form', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h2')?.textContent).toContain('Entre na sua conta');
    expect(compiled.querySelector('#login-email')).toBeTruthy();
    expect(compiled.querySelector('#login-password')).toBeTruthy();
    expect(compiled.textContent).toContain('Protótipo local');
  });

  it('should let a user create a prototype account and enter the student workspace', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    Array.from(compiled.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Criar conta'))
      ?.click();
    fixture.detectChanges();

    const name = compiled.querySelector<HTMLInputElement>('#register-name');
    const email = compiled.querySelector<HTMLInputElement>('#register-email');
    const password = compiled.querySelector<HTMLInputElement>('#register-password');
    expect(name).toBeTruthy();
    expect(email).toBeTruthy();
    expect(password).toBeTruthy();
    name!.value = 'Ana Exemplo';
    name!.dispatchEvent(new Event('input'));
    email!.value = 'ana@example.com';
    email!.dispatchEvent(new Event('input'));
    password!.value = 'senha123';
    password!.dispatchEvent(new Event('input'));
    compiled
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(compiled.querySelector('h1')?.textContent).toContain('Seus chamados');
    expect(compiled.textContent).toContain('criada nesta sessão');
  });

  it('should let the prototype open the professor workspace', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    Array.from(compiled.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Área do professor'))
      ?.click();
    fixture.detectChanges();

    const email = compiled.querySelector<HTMLInputElement>('#login-email');
    const password = compiled.querySelector<HTMLInputElement>('#login-password');
    expect(email).toBeTruthy();
    expect(password).toBeTruthy();
    email!.value = 'professor@example.com';
    email!.dispatchEvent(new Event('input'));
    password!.value = 'senha123';
    password!.dispatchEvent(new Event('input'));
    compiled
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(compiled.querySelector('h1')?.textContent).toContain('Chamados para revisar');
    expect(compiled.textContent).toContain('Resposta de demonstração');
    expect(compiled.textContent).toContain('Ver mais detalhes');
  });

  it('should add a student call to the local history without calling the backend', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    const email = compiled.querySelector<HTMLInputElement>('#login-email');
    const password = compiled.querySelector<HTMLInputElement>('#login-password');
    expect(email).toBeTruthy();
    expect(password).toBeTruthy();
    email!.value = 'aluno@example.com';
    email!.dispatchEvent(new Event('input'));
    password!.value = 'senha123';
    password!.dispatchEvent(new Event('input'));
    compiled
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const teacherSelect = compiled.querySelector<HTMLSelectElement>('#professor');
    const callText = compiled.querySelector<HTMLTextAreaElement>('#call-text');
    expect(teacherSelect).toBeTruthy();
    expect(callText).toBeTruthy();
    teacherSelect!.value = 'professora-maria';
    teacherSelect!.dispatchEvent(new Event('change'));
    callText!.value = 'Preciso de ajuda com a atividade de matemática.';
    callText!.dispatchEvent(new Event('input'));
    compiled
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(compiled.textContent).toContain('Chamado de demonstração enviado');
    expect(compiled.textContent).toContain('Maria Oliveira');
    expect(compiled.textContent).toContain('Preciso de ajuda com a atividade de matemática.');
  });
});
