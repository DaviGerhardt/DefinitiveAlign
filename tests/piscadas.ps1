# Conta piscadas da animacao: le sem parar pontos da moldura do logo, que nunca mudam de cor.
# ./tests/piscadas.ps1 <instalador.exe>  (no GitHub Actions). Devolve o total de leituras erradas.
param([string]$exe)
if (-not $env:CI) { throw 'So no CI.' }
Add-Type -TypeDefinition @'
using System; using System.Text; using System.Diagnostics; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class P {
  public struct R { public int L, T, Rr, B; } public struct Pt { public int X, Y; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref Pt p);
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("gdi32.dll")] static extern uint GetPixel(IntPtr dc, int x, int y);
  // telaGrande: ponto no aro do logo; senao, no logo pequeno do canto
  public static string Medir(string titulo, bool grande, double seg) {
    IntPtr h = FindWindow(null, titulo); if (h == IntPtr.Zero) return "sem janela";
    Pt o = new Pt(); ClientToScreen(h, ref o); R r; GetClientRect(h, out r); IntPtr dc = GetDC(IntPtr.Zero);
    int x = grande ? o.X + 82 : o.X + r.Rr - 28, y = grande ? o.Y + 78 : o.Y + 6, n = 0, bad = 0; var c = new Dictionary<uint, int>(); var seq = new List<uint>();
    var t = Stopwatch.StartNew(); while (t.Elapsed.TotalSeconds < seg) { uint p = GetPixel(dc, x, y); seq.Add(p); int k; c.TryGetValue(p, out k); c[p] = k + 1; n++; }
    uint m = 0; int best = 0; foreach (var e in c) if (e.Value > best) { best = e.Value; m = e.Key; }
    foreach (uint p in seq) if (Math.Abs((int)(p & 255) - (int)(m & 255)) + Math.Abs((int)(p >> 8 & 255) - (int)(m >> 8 & 255)) + Math.Abs((int)(p >> 16 & 255) - (int)(m >> 16 & 255)) > 24) bad++;
    return bad + " erradas de " + n + " (cor " + m.ToString("X6") + ", " + c.Count + " cores)";
  }
}
'@
$t = 'Instalar o DefinitiveAlign'
$null = Start-Process $exe; Start-Sleep 5
$a = [P]::Medir($t, $true, 8)
$sh = New-Object -ComObject WScript.Shell; $null = $sh.AppActivate($t); Start-Sleep -Milliseconds 400; $sh.SendKeys('~'); Start-Sleep 1
$b = [P]::Medir($t, $false, 8)
Get-Process | Where-Object { $_.ProcessName -like 'DefinitiveAlign-Setup*' } | Stop-Process -Force -ErrorAction SilentlyContinue
Write-Host "$(Split-Path $exe -Leaf): logo grande: $a | logo pequeno: $b"
