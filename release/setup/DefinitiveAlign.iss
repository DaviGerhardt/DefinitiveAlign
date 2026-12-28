; Instalador do DefinitiveAlign (Inno Setup 6.6 ou mais novo) - by revmpt
; montado por release/build.js

#ifndef AppVer
  #define AppVer "0.0.0"
#endif
#define AppId "{{4FB6641E-FDC9-4949-A47C-170C690B0A0C}"

[Setup]
AppId={#AppId}
AppName=DefinitiveAlign
AppVersion={#AppVer}
AppVerName=DefinitiveAlign {#AppVer}
AppPublisher=revmpt
AppPublisherURL=https://github.com/DaviGerhardt/DefinitiveAlign
AppSupportURL=https://github.com/DaviGerhardt/DefinitiveAlign
AppUpdatesURL=https://github.com/DaviGerhardt/DefinitiveAlign/releases
AppCopyright=by revmpt
VersionInfoVersion={#AppVer}
VersionInfoProductName=DefinitiveAlign
VersionInfoDescription=Instalador do DefinitiveAlign
VersionInfoCompany=revmpt
; o Premiere so procura plugins nesta pasta, por isso ela nao muda
DefaultDirName={userappdata}\Adobe\CEP\extensions\DefinitiveAlign
UsePreviousAppDir=no
DisableDirPage=yes
DirExistsWarning=no
UninstallFilesDir={localappdata}\Programs\DefinitiveAlign
PrivilegesRequired=lowest
DisableProgramGroupPage=yes
DisableWelcomePage=no
DisableReadyPage=no
ShowLanguageDialog=no
CloseApplications=no
OutputDir={#OutDir}
OutputBaseFilename=DefinitiveAlign-Setup-v{#AppVer}
SetupIconFile=icon.ico
UninstallDisplayIcon={localappdata}\Programs\DefinitiveAlign\icon.ico
UninstallDisplayName=DefinitiveAlign
WizardStyle=modern dark
WizardSizePercent=100
WizardImageFile=wizard-164.bmp,wizard-205.bmp,wizard-246.bmp,wizard-287.bmp,wizard-328.bmp,wizard-410.bmp
WizardSmallImageFile=small-55.bmp,small-69.bmp,small-82.bmp,small-96.bmp,small-110.bmp,small-138.bmp
WizardImageStretch=yes
Compression=lzma2/max
LZMADictionarySize=16384
LZMANumBlockThreads=1
SolidCompression=yes

[Languages]
Name: "pt"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Messages]
pt.SetupWindowTitle=Instalar o DefinitiveAlign
pt.WelcomeLabel1=Bem-vindo ao DefinitiveAlign
pt.WelcomeLabel2=Anchor Point e Align no Premiere Pro, com um clique.%n%nVamos colocar o DefinitiveAlign {#AppVer} no seu Premiere.
pt.WizardReady=Pronto para instalar
pt.ReadyLabel1=Confira e clique em Instalar.
pt.ReadyLabel2a=O que vai ser instalado:
pt.ReadyLabel2b=O que vai ser instalado:
pt.ButtonNext=&Avançar >
pt.FinishedHeadingLabel=Tudo pronto!
pt.FinishedLabel=O DefinitiveAlign {#AppVer} foi instalado.%n%nNo Premiere, abra Janela › Extensões › DefinitiveAlign.%n%nSe ele não aparecer na lista, feche e abra o Premiere.
pt.FinishedLabelNoIcons=O DefinitiveAlign {#AppVer} foi instalado.%n%nNo Premiere, abra Janela › Extensões › DefinitiveAlign.%n%nSe ele não aparecer na lista, feche e abra o Premiere.
pt.ConfirmUninstall=Remover o DefinitiveAlign deste computador?%n%nSeus projetos do Premiere não são tocados.
pt.UninstalledAll=O DefinitiveAlign foi removido.

[InstallDelete]
; so o codigo do painel; os ajustes ficam em %APPDATA%\DefinitiveAlign
Type: filesandordirs; Name: "{app}\js"
Type: filesandordirs; Name: "{app}\css"
Type: filesandordirs; Name: "{app}\jsx"

[Files]
; quadros do logo animado (so para a tela do instalador; ficam no topo para abrir rapido)
Source: "anim\*.bmp"; Flags: dontcopy
Source: "icon.ico"; DestDir: "{localappdata}\Programs\DefinitiveAlign"; Flags: ignoreversion
; o manifest vai por ultimo: e por ele que o painel sabe que a versao nova chegou inteira
Source: "{#SrcDir}\*"; DestDir: "{app}"; Excludes: "\CSXS\*"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#SrcDir}\.debug"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SrcDir}\CSXS\*"; DestDir: "{app}\CSXS"; Flags: ignoreversion

[Registry]
; libera extensoes nao assinadas no Premiere (sem Creative Cloud, sem loja)
Root: HKCU; Subkey: "Software\Adobe\CSXS.9"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.10"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.11"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.12"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.13"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.14"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.15"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.16"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"

[UninstallDelete]
; ajustes e registro do painel (so os arquivos que ele mesmo cria)
Type: files; Name: "{userappdata}\DefinitiveAlign\config.json"
Type: files; Name: "{userappdata}\DefinitiveAlign\registro.txt"
Type: files; Name: "{userappdata}\DefinitiveAlign\diagnostico.txt"
Type: filesandordirs; Name: "{userappdata}\DefinitiveAlign\backup"
Type: dirifempty; Name: "{userappdata}\DefinitiveAlign"
Type: dirifempty; Name: "{app}"
Type: dirifempty; Name: "{localappdata}\Programs\DefinitiveAlign"

[Code]
const
  QUADROS = 48;
type
  TQuadros = array of TBitmap;
var
  ModoPage: TInputOptionWizardPage;
  DesinstStr, VersaoAnt: String;
  Desinstalou: Boolean;
  // animação: o anchor vai ate o canto e a imagem da um pop a partir dele
  GrandeQ, PequenoQ: TQuadros;
  Grande, Pequeno: TBitmapImage; // imagens fixas do instalador; os quadros vao por cima
  Mem: LongWord;
  GW, GH, GX0, GY0, GX1, GY1: Integer;
  Quadro, Passo, Conta: Integer;
  Relogio: LongWord;

function SetTimer(hWnd, nIDEvent, uElapse, lpTimerFunc: LongWord): LongWord; external 'SetTimer@user32.dll stdcall';
function GetDC(hWnd: HWND): LongWord; external 'GetDC@user32.dll stdcall';
function ReleaseDC(hWnd: HWND; DC: LongWord): Integer; external 'ReleaseDC@user32.dll stdcall';
function CreateCompatibleDC(DC: LongWord): LongWord; external 'CreateCompatibleDC@gdi32.dll stdcall';
function DeleteDC(DC: LongWord): BOOL; external 'DeleteDC@gdi32.dll stdcall';
function SelectObject(DC, Obj: LongWord): LongWord; external 'SelectObject@gdi32.dll stdcall';
function SetStretchBltMode(DC: LongWord; Mode: Integer): Integer; external 'SetStretchBltMode@gdi32.dll stdcall';
function StretchBlt(DC: LongWord; X, Y, W, H: Integer; Src: LongWord; SX, SY, SW, SH: Integer; Rop: LongWord): BOOL; external 'StretchBlt@gdi32.dll stdcall';
function KillTimer(hWnd, uIDEvent: LongWord): BOOL; external 'KillTimer@user32.dll stdcall';

function Dois(N: Integer): String;
begin
  Result := IntToStr(N);
  if N < 10 then Result := '0' + Result;
end;

// carrega os quadros de um tamanho; qualquer falha = sem animação (o instalador segue igual)
function Carregar(Pre: String; var L: TQuadros): Boolean;
var I: Integer; F: String;
begin
  Result := False;
  try
    SetArrayLength(L, QUADROS);
    for I := 0 to QUADROS - 1 do
    begin
      F := Pre + '-' + Dois(I) + '.bmp';
      ExtractTemporaryFile(F);
      L[I] := TBitmap.Create;
      L[I].LoadFromFile(ExpandConstant('{tmp}\') + F);
    end;
    Result := True;
  except
    SetArrayLength(L, 0);
  end;
end;

// desenha direto na janela: trocar o Bitmap do controle apaga o fundo a cada quadro e a imagem pisca
procedure Pintar(Dono: TWinControl; Q: TBitmap; X, Y, W, H: Integer);
var DC, Velho: LongWord;
begin
  DC := GetDC(Dono.Handle);
  if DC = 0 then Exit;
  Velho := SelectObject(Mem, Q.Handle);
  SetStretchBltMode(DC, 4);
  StretchBlt(DC, X, Y, W, H, Mem, 0, 0, Q.Width, Q.Height, $00CC0020);
  SelectObject(Mem, Velho);
  ReleaseDC(Dono.Handle, DC);
end;

procedure Girar(H, Msg, Id, Tempo: LongWord);
begin
  try
    Conta := Conta + 1;
    if Conta < Passo then Exit;
    Conta := 0;
    Quadro := (Quadro + 1) mod QUADROS;
    if (Grande <> nil) and Grande.Visible and Grande.Parent.Visible then
      Pintar(Grande.Parent, GrandeQ[Quadro], Grande.Left + (GX0 * Grande.Width) div GW, Grande.Top + (GY0 * Grande.Height) div GH,
        ((GX1 - GX0) * Grande.Width) div GW, ((GY1 - GY0) * Grande.Height) div GH);
    if (Pequeno <> nil) and Pequeno.Visible and Pequeno.Parent.Visible then
      Pintar(Pequeno.Parent, PequenoQ[Quadro], Pequeno.Left, Pequeno.Top, Pequeno.Width, Pequeno.Height);
  except
    KillTimer(0, Relogio);
    Relogio := 0;
  end;
end;

procedure IniciarAnimacao();
var B: TBitmapImage; W, S: Integer;
begin
  try
    B := WizardForm.WizardBitmapImage;
    W := B.Width;
    if W <= 170 then begin GW := 164; GH := 314; GX0 := 17; GY0 := 55; GX1 := 148; GY1 := 186; end
    else if W <= 250 then begin GW := 246; GH := 471; GX0 := 25; GY0 := 82; GX1 := 222; GY1 := 279; end
    else begin GW := 328; GH := 628; GX0 := 33; GY0 := 110; GX1 := 295; GY1 := 372; end;
    if Carregar('w' + IntToStr(GW), GrandeQ) then Grande := B;
    W := WizardForm.WizardSmallBitmapImage.Width;
    if W <= 60 then S := 55 else if W <= 90 then S := 82 else S := 110;
    if Carregar('s' + IntToStr(S), PequenoQ) then Pequeno := WizardForm.WizardSmallBitmapImage;
    if (Grande = nil) and (Pequeno = nil) then Exit;
    Mem := CreateCompatibleDC(0);
    if Mem = 0 then Exit;
    // uma volta a cada 2,4 segundos
    Passo := 1;
    Relogio := SetTimer(0, 0, 50, CreateCallback(@Girar));
  except
    Grande := nil;
    Pequeno := nil;
  end;
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if Grande = nil then Exit;
  if CurPageID = wpFinished then Grande := WizardForm.WizardBitmapImage2 else Grande := WizardForm.WizardBitmapImage;
end;

procedure DeinitializeSetup();
begin
  if Relogio <> 0 then KillTimer(0, Relogio);
  Relogio := 0;
  if Mem <> 0 then DeleteDC(Mem);
  Mem := 0;
end;

// já tem um DefinitiveAlign? Vale também para quem instalou pelo .bat antigo (sem registro no Windows)
function JaInstalado(): Boolean;
var M: AnsiString; S: String; P: Integer;
begin
  DesinstStr := '';
  if not RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{4FB6641E-FDC9-4949-A47C-170C690B0A0C}_is1', 'UninstallString', DesinstStr) then DesinstStr := '';
  VersaoAnt := '';
  Result := LoadStringFromFile(ExpandConstant('{userappdata}\Adobe\CEP\extensions\DefinitiveAlign\CSXS\manifest.xml'), M);
  if not Result then Exit;
  S := String(M);
  P := Pos('ExtensionBundleVersion="', S);
  if P = 0 then Exit;
  S := Copy(S, P + 24, 20);
  VersaoAnt := Copy(S, 1, Pos('"', S) - 1);
end;

// instalado de novo: escolher entre atualizar e desinstalar
procedure InitializeWizard();
var Sub, Acao: String; A, B: Int64;
begin
  if WizardSilent() then Exit;
  IniciarAnimacao();
  if not JaInstalado() then Exit;
  Acao := 'Atualizar o DefinitiveAlign para a versão {#AppVer}';
  if VersaoAnt <> '' then
  begin
    Sub := 'Instalado: versão ' + VersaoAnt + '   ·   Este instalador: versão {#AppVer}';
    if StrToVersion(VersaoAnt, A) and StrToVersion('{#AppVer}', B) then
    begin
      if ComparePackedVersion(A, B) = 0 then Acao := 'Reinstalar o DefinitiveAlign {#AppVer}';
      if ComparePackedVersion(A, B) > 0 then Acao := 'Voltar para a versão {#AppVer} (a sua é mais nova)';
    end;
  end else Sub := 'Este instalador: versão {#AppVer}';
  ModoPage := CreateInputOptionPage(wpWelcome, 'O DefinitiveAlign já está neste computador', Sub,
    'O que você quer fazer? Atualizar mantém os seus ajustes.', True, False);
  ModoPage.Add(Acao);
  if DesinstStr <> '' then ModoPage.Add('Desinstalar o DefinitiveAlign');
  ModoPage.SelectedValueIndex := 0;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var R: Integer;
begin
  Result := True;
  if (ModoPage = nil) or (CurPageID <> ModoPage.ID) or (ModoPage.SelectedValueIndex <> 1) then Exit;
  Result := False;
  if MsgBox('Desinstalar o DefinitiveAlign?' + #13#10 + #13#10 + 'Seus projetos do Premiere não são tocados.', mbConfirmation, MB_YESNO) <> IDYES then Exit;
  if Exec(RemoveQuotes(DesinstStr), '/SILENT /NORESTART', '', SW_SHOW, ewWaitUntilTerminated, R) then
    MsgBox('O DefinitiveAlign foi removido.', mbInformation, MB_OK)
  else
    MsgBox('Não consegui abrir o desinstalador. Use Configurações do Windows › Aplicativos › DefinitiveAlign.', mbError, MB_OK);
  Desinstalou := True;
  WizardForm.Close;
end;

procedure CancelButtonClick(CurPageID: Integer; var Cancel, Confirm: Boolean);
begin
  if Desinstalou then Confirm := False;
end;

// resumo antes de instalar
function UpdateReadyMemo(Space, NewLine, MemoUserInfoInfo, MemoDirInfo, MemoTypeInfo, MemoComponentsInfo, MemoGroupInfo, MemoTasksInfo: String): String;
begin
  Result := 'DefinitiveAlign {#AppVer}' + NewLine + NewLine +
    'Onde aparece no Premiere:' + NewLine + Space + 'Janela › Extensões › DefinitiveAlign' + NewLine + NewLine +
    'Pasta do plugin:' + NewLine + Space + ExpandConstant('{app}') + NewLine + NewLine +
    'Pode instalar com o Premiere aberto.';
end;
