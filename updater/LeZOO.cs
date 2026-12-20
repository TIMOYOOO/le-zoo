// Le ZOO installer: Java 17, Forge, the packwiz pack and a profile in the official Minecraft Launcher.
// Build with build.ps1 (csc of .NET Framework 4, so C# 5 only).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

static class Program
{
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    [STAThread]
    static int Main(string[] args)
    {
        SetProcessDPIAware();
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        var form = new MainForm(args.Contains("--no-launch"));
        Application.Run(form);
        return form.ExitCode;
    }
}

class MainForm : Form
{
    const string PackUrl = "https://raw.githubusercontent.com/TIMOYOOO/le-zoo/main/pack.toml";
    const string ForgeVersion = "1.20.1-47.4.29";
    const string VersionId = "1.20.1-forge-47.4.29";
    const string ForgeUrl = "https://maven.minecraftforge.net/net/minecraftforge/forge/" + ForgeVersion + "/forge-" + ForgeVersion + "-installer.jar";
    const string JreUrl = "https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jre/hotspot/normal/eclipse";
    const string BootstrapUrl = "https://github.com/packwiz/packwiz-installer-bootstrap/releases/download/v0.0.3/packwiz-installer-bootstrap.jar";
    const string StoreLauncher = @"shell:AppsFolder\Microsoft.4297127D64EC6_8wekyb3d8bbwe!Minecraft";

    // APPDATA read from the environment (not GetFolderPath) so a test can point it elsewhere.
    static readonly string AppData = Environment.GetEnvironmentVariable("APPDATA");
    readonly string Mc = Path.Combine(AppData, ".minecraft");
    readonly string Game = Path.Combine(AppData, "LeZOO");
    readonly string Tools;
    readonly string Profiles;
    readonly string LogPath;
    readonly bool noLaunch;
    public int ExitCode = 1;

    readonly Label step = new Label();
    readonly ProgressBar bar = new ProgressBar();
    readonly TextBox log = new TextBox();
    readonly Button retry = new Button();

    public MainForm(bool noLaunch)
    {
        this.noLaunch = noLaunch;
        Tools = Path.Combine(Game, ".updater");
        Profiles = Path.Combine(Mc, "launcher_profiles.json");
        LogPath = Path.Combine(Tools, "installation.log");

        Text = "Le ZOO";
        Font = new Font("Segoe UI", 10f);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(680, 440);
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(32, 34, 37);
        ForeColor = Color.Gainsboro;

        var title = new Label { Text = "Le ZOO", Font = new Font("Segoe UI Semibold", 20f), AutoSize = true, Location = new Point(20, 14) };
        step.SetBounds(22, 64, 636, 26);
        step.Text = "Préparation...";
        bar.SetBounds(22, 94, 636, 22);
        bar.Style = ProgressBarStyle.Marquee;
        log.SetBounds(22, 128, 636, 250);
        log.Multiline = true;
        log.ReadOnly = true;
        log.ScrollBars = ScrollBars.Vertical;
        log.Font = new Font("Consolas", 8.5f);
        log.BackColor = Color.FromArgb(20, 21, 23);
        log.ForeColor = Color.Silver;
        log.BorderStyle = BorderStyle.FixedSingle;
        retry.SetBounds(538, 392, 120, 32);
        retry.Text = "Réessayer";
        retry.Visible = false;
        retry.FlatStyle = FlatStyle.System;
        retry.Click += delegate { StartWork(); };
        Controls.AddRange(new Control[] { title, step, bar, log, retry });
        Shown += delegate { StartWork(); };
    }

    void StartWork()
    {
        retry.Visible = false;
        new Thread(Work) { IsBackground = true }.Start();
    }

    void Work()
    {
        try
        {
            Directory.CreateDirectory(Tools);
            File.AppendAllText(LogPath, Environment.NewLine + "=== " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " ===" + Environment.NewLine);
            Install();
            ExitCode = 0;
            Ui(delegate { Done(); });
        }
        catch (Exception e)
        {
            Log("ERREUR : " + e.Message);
            Ui(delegate
            {
                step.Text = "Échec. Envoie une capture de cette fenêtre sur le Discord.";
                step.ForeColor = Color.IndianRed;
                bar.Style = ProgressBarStyle.Blocks;
                bar.Value = 0;
                retry.Visible = true;
                if (noLaunch) Close();
            });
        }
    }

    void Install()
    {
        if (!File.Exists(Profiles))
            throw new Exception("Minecraft Launcher introuvable. Installe le launcher officiel (minecraft.net), connecte-toi une fois, puis clique sur Réessayer.");
        // The launcher rewrites launcher_profiles.json when it exits: it must be closed while we add our profile.
        if (!noLaunch) CloseLauncher();

        Step("Étape 1/4 : Java");
        string java = FindJava();
        if (java == null)
        {
            string zip = Path.Combine(Tools, "jre.zip");
            string dir = Path.Combine(Tools, "jre");
            Download(JreUrl, zip, "Java 17");
            if (Directory.Exists(dir)) Directory.Delete(dir, true);
            ZipFile.ExtractToDirectory(zip, dir);
            File.Delete(zip);
            java = FindJava();
            if (java == null) throw new Exception("Java n'a pas pu être installé.");
        }
        Log("Java : " + java);

        Step("Étape 2/4 : Forge " + ForgeVersion);
        if (File.Exists(Path.Combine(Mc, "versions", VersionId, VersionId + ".json")))
            Log("Forge déjà installé.");
        else
        {
            string installer = Path.Combine(Tools, "forge-installer.jar");
            Download(ForgeUrl, installer, "Forge");
            Step("Étape 2/4 : installation de Forge (environ une minute)");
            Indeterminate();
            Run(java, "-jar \"" + installer + "\" --installClient \"" + Mc + "\"", Tools, null);
        }

        Step("Étape 3/4 : mods et configs");
        string bootstrap = Path.Combine(Tools, "packwiz-installer-bootstrap.jar");
        if (!File.Exists(bootstrap)) Download(BootstrapUrl, bootstrap, "l'outil de mise à jour");
        Indeterminate();
        var counter = new Regex(@"^\((\d+)/(\d+)\)");
        Run(java, "-jar \"" + bootstrap + "\" -g -s client " + PackUrl, Game, delegate(string line)
        {
            Match m = counter.Match(line);
            if (m.Success) Progress(int.Parse(m.Groups[1].Value), int.Parse(m.Groups[2].Value));
        });
        RetireStrayJars();

        Step("Étape 4/4 : profil du launcher");
        WriteProfile();
    }

    string FindJava()
    {
        string dir = Path.Combine(Tools, "jre");
        if (!Directory.Exists(dir)) return null;
        return Directory.GetFiles(dir, "java.exe", SearchOption.AllDirectories).FirstOrDefault();
    }

    // Jars absent from the pack (old versions, mods removed or added by hand) leave mods/ so they cannot clash.
    void RetireStrayJars()
    {
        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        var state = ser.Deserialize<Dictionary<string, object>>(File.ReadAllText(Path.Combine(Game, "packwiz.json")));
        var keep = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var entry in (Dictionary<string, object>)state["cachedFiles"])
        {
            var file = entry.Value as Dictionary<string, object>;
            object loc;
            if (file != null && file.TryGetValue("cachedLocation", out loc) && loc != null)
                keep.Add(((string)loc).Replace('\\', '/'));
        }
        string mods = Path.Combine(Game, "mods");
        string retired = Path.Combine(Game, "mods_retires");
        foreach (string jar in Directory.GetFiles(mods, "*.jar"))
        {
            string name = Path.GetFileName(jar);
            if (keep.Contains("mods/" + name)) continue;
            Directory.CreateDirectory(retired);
            string dest = Path.Combine(retired, name);
            if (File.Exists(dest)) File.Delete(dest);
            File.Move(jar, dest);
            Log("Retiré : " + name + " (déplacé dans mods_retires)");
        }
    }

    // "Le ZOO" profile; RAM is set once, the player may change it afterwards.
    void WriteProfile()
    {
        var ser = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        var root = ser.Deserialize<Dictionary<string, object>>(File.ReadAllText(Profiles));
        object o;
        var profiles = root.TryGetValue("profiles", out o) ? o as Dictionary<string, object> : null;
        if (profiles == null) { profiles = new Dictionary<string, object>(); root["profiles"] = profiles; }
        string now = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ");
        var p = profiles.TryGetValue("lezoo", out o) ? o as Dictionary<string, object> : null;
        if (p == null)
        {
            ulong ramGb = new Microsoft.VisualBasic.Devices.ComputerInfo().TotalPhysicalMemory >> 30;
            ulong xmx = Math.Max(4UL, Math.Min(10UL, ramGb / 2));
            p = new Dictionary<string, object>();
            p["name"] = "Le ZOO";
            p["type"] = "custom";
            p["icon"] = "Furnace";
            p["created"] = now;
            p["javaArgs"] = "-Xmx" + xmx + "G -Xms2G -XX:+UseG1GC -XX:MaxGCPauseMillis=50";
            profiles["lezoo"] = p;
            Log("Profil créé, mémoire : " + xmx + " Go");
        }
        p["lastVersionId"] = VersionId;
        p["gameDir"] = Game;
        p["lastUsed"] = now;
        // The Forge installer adds its own "forge" profile on the same version but in .minecraft, without our mods:
        // the launcher would pick it and the player would join with vanilla Forge.
        var forge = profiles.TryGetValue("forge", out o) ? o as Dictionary<string, object> : null;
        if (forge != null && VersionId.Equals(forge.ContainsKey("lastVersionId") ? forge["lastVersionId"] : null) && !forge.ContainsKey("gameDir"))
        {
            profiles.Remove("forge");
            Log("Profil \"forge\" sans mods retiré du launcher.");
        }
        string backup = Profiles + ".avant-lezoo";
        if (!File.Exists(backup)) File.Copy(Profiles, backup);
        File.WriteAllText(Profiles, ser.Serialize(root), new UTF8Encoding(false));
    }

    void CloseLauncher()
    {
        foreach (string name in new[] { "MinecraftLauncher", "Minecraft" })
            foreach (Process proc in Process.GetProcessesByName(name))
            {
                Log("Fermeture du Minecraft Launcher...");
                proc.CloseMainWindow();
                if (!proc.WaitForExit(5000)) { proc.Kill(); proc.WaitForExit(5000); }
            }
    }

    void Done()
    {
        bar.Style = ProgressBarStyle.Blocks;
        bar.Value = bar.Maximum;
        step.ForeColor = Color.LightGreen;
        if (noLaunch) { step.Text = "Le ZOO est prêt."; Close(); return; }
        step.Text = "Le ZOO est prêt ! Ouverture du Minecraft Launcher, profil \"Le ZOO\"...";
        try { LaunchLauncher(); }
        catch (Exception e)
        {
            step.Text = "Le ZOO est prêt. Ouvre le Minecraft Launcher et choisis le profil \"Le ZOO\".";
            Log("Launcher non ouvert : " + e.Message);
            return;
        }
        var t = new System.Windows.Forms.Timer { Interval = 4000 };
        t.Tick += delegate { t.Stop(); Close(); };
        t.Start();
    }

    static void LaunchLauncher()
    {
        foreach (string pf in new[] { Environment.GetEnvironmentVariable("ProgramFiles(x86)"), Environment.GetEnvironmentVariable("ProgramFiles") })
        {
            if (pf == null) continue;
            string exe = Path.Combine(pf, "Minecraft Launcher", "MinecraftLauncher.exe");
            if (File.Exists(exe)) { Process.Start(exe); return; }
        }
        Process.Start("explorer.exe", StoreLauncher);
    }

    void Download(string url, string dest, string what)
    {
        Step(stage.Split(':')[0].TrimEnd() + " : téléchargement de " + what);
        Log("Téléchargement : " + url);
        var req = (HttpWebRequest)WebRequest.Create(url);
        req.UserAgent = "LeZOO-Installer";
        string part = dest + ".part";
        using (var resp = req.GetResponse())
        using (var input = resp.GetResponseStream())
        using (var output = File.Create(part))
        {
            long total = resp.ContentLength, done = 0;
            var buf = new byte[81920];
            int n;
            while ((n = input.Read(buf, 0, buf.Length)) > 0)
            {
                output.Write(buf, 0, n);
                done += n;
                if (total > 0) Progress(done, total);
            }
        }
        if (File.Exists(dest)) File.Delete(dest);
        File.Move(part, dest);
    }

    void Run(string exe, string args, string cwd, Action<string> onLine)
    {
        Directory.CreateDirectory(cwd);
        var psi = new ProcessStartInfo(exe, args)
        {
            WorkingDirectory = cwd,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        using (var proc = new Process { StartInfo = psi })
        {
            DataReceivedEventHandler handler = delegate(object s, DataReceivedEventArgs e)
            {
                if (e.Data == null) return;
                Log(e.Data);
                if (onLine != null) onLine(e.Data);
            };
            proc.OutputDataReceived += handler;
            proc.ErrorDataReceived += handler;
            proc.Start();
            proc.BeginOutputReadLine();
            proc.BeginErrorReadLine();
            proc.WaitForExit();
            if (proc.ExitCode != 0)
                throw new Exception(Path.GetFileName(exe) + " a échoué (code " + proc.ExitCode + "). Le détail est dans le journal ci-dessus.");
        }
    }

    readonly object logLock = new object();

    void Log(string line)
    {
        lock (logLock) { try { File.AppendAllText(LogPath, line + Environment.NewLine); } catch (IOException) { } }
        Ui(delegate
        {
            if (log.TextLength > 200000) log.Text = log.Text.Substring(100000);
            log.AppendText(line + Environment.NewLine);
        });
    }

    string stage = "";
    void Step(string text) { stage = text; Log("--- " + text); Ui(delegate { step.Text = text; }); }
    void Indeterminate() { Ui(delegate { bar.Style = ProgressBarStyle.Marquee; }); }

    void Progress(long done, long total)
    {
        int pct = (int)Math.Min(100, done * 100 / total);
        Ui(delegate
        {
            bar.Style = ProgressBarStyle.Continuous;
            bar.Value = pct;
        });
    }

    void Ui(MethodInvoker action)
    {
        if (IsDisposed) return;
        if (InvokeRequired) BeginInvoke(action); else action();
    }
}
