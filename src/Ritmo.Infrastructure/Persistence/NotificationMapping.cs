using Microsoft.EntityFrameworkCore;

namespace Ritmo;

public partial class RitmoDb
{
    private void ConfigureNotifications(ModelBuilder model)
    {
        Scope<NotificationSettings>(model);
        Scope<NotificationPreference>(model);
        Scope<DeviceSubscription>(model);
        Scope<UserNotification>(model);
        Scope<NotificationDelivery>(model);
        Scope<AutomaticReport>(model);
        model.Entity<NotificationSettings>().ToTable("NotificationSettings").HasKey(x => x.UserId);
        model.Entity<NotificationSettings>().HasIndex(x => x.NextScanAt);
        model.Entity<NotificationSettings>().Property(x => x.TimeZone).HasMaxLength(100);
        model.Entity<NotificationSettings>().Property(x => x.RoutineFingerprint).HasMaxLength(64).IsUnicode(false);
        model.Entity<NotificationPreference>().ToTable("NotificationPreferences").HasKey(x => new { x.UserId, x.Category });
        model.Entity<NotificationPreference>().Property(x => x.Times).HasMaxLength(40);
        model.Entity<DeviceSubscription>().ToTable("PushSubscriptions");
        model.Entity<DeviceSubscription>().HasAlternateKey(x => new { x.UserId, x.Id });
        model.Entity<DeviceSubscription>().Property(x => x.Endpoint).HasMaxLength(2048);
        model.Entity<DeviceSubscription>().Property(x => x.EndpointHash).HasMaxLength(64).IsUnicode(false);
        model.Entity<DeviceSubscription>().Property(x => x.P256dh).HasMaxLength(150).IsUnicode(false);
        model.Entity<DeviceSubscription>().Property(x => x.Auth).HasMaxLength(50).IsUnicode(false);
        model.Entity<DeviceSubscription>().HasIndex(x => x.EndpointHash).IsUnique().HasFilter("[Enabled] = 1");
        model.Entity<DeviceSubscription>().HasIndex(x => new { x.UserId, x.DeviceId });
        model.Entity<UserNotification>().ToTable("Notifications");
        model.Entity<UserNotification>().HasAlternateKey(x => new { x.UserId, x.Id });
        model.Entity<UserNotification>().HasIndex(x => new { x.UserId, x.DeduplicationKey }).IsUnique();
        model.Entity<UserNotification>().Property(x => x.DeduplicationKey).HasMaxLength(200).IsUnicode(false);
        model.Entity<UserNotification>().Property(x => x.Title).HasMaxLength(150);
        model.Entity<UserNotification>().Property(x => x.Body).HasMaxLength(600);
        model.Entity<UserNotification>().Property(x => x.Url).HasMaxLength(200);
        model.Entity<UserNotification>().HasIndex(x => new { x.UserId, x.CreatedAt });
        model.Entity<UserNotification>().HasOne<AutomaticReport>().WithMany().HasForeignKey(x => new { x.UserId, x.ReportId })
            .HasPrincipalKey(x => new { x.UserId, x.Id }).OnDelete(DeleteBehavior.NoAction);
        model.Entity<AutomaticReport>().ToTable("AutomaticReports");
        model.Entity<AutomaticReport>().HasAlternateKey(x => new { x.UserId, x.Id });
        model.Entity<AutomaticReport>().HasIndex(x => new { x.UserId, x.ReportKey }).IsUnique();
        model.Entity<AutomaticReport>().Property(x => x.ReportKey).HasMaxLength(200).IsUnicode(false);
        model.Entity<AutomaticReport>().Property(x => x.Title).HasMaxLength(150);
        model.Entity<AutomaticReport>().Property(x => x.Summary).HasMaxLength(600);
        model.Entity<AutomaticReport>().Property(x => x.Evidence).HasMaxLength(-1);
        model.Entity<AutomaticReport>().HasIndex(x => new { x.UserId, x.CreatedAt });
        model.Entity<NotificationDelivery>().ToTable("NotificationDeliveries");
        model.Entity<NotificationDelivery>().HasIndex(x => new { x.NotificationId, x.SubscriptionId }).IsUnique();
        model.Entity<NotificationDelivery>().HasIndex(x => new { x.UserId, x.State, x.NextAttemptAt });
        model.Entity<NotificationDelivery>().Property(x => x.LeaseId).IsConcurrencyToken();
        model.Entity<NotificationDelivery>().HasOne<UserNotification>().WithMany().HasForeignKey(x => new { x.UserId, x.NotificationId })
            .HasPrincipalKey(x => new { x.UserId, x.Id }).OnDelete(DeleteBehavior.NoAction);
        model.Entity<NotificationDelivery>().HasOne<DeviceSubscription>().WithMany().HasForeignKey(x => new { x.UserId, x.SubscriptionId })
            .HasPrincipalKey(x => new { x.UserId, x.Id }).OnDelete(DeleteBehavior.NoAction);
    }
}
