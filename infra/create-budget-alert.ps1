# Crea una alerta de presupuesto Zero-Spend en AWS Billing.
# Avisa por email en cuanto se detecte CUALQUIER cobro (límite: $0.01).
#
# Uso:
#   .\infra\create-budget-alert.ps1 -Email "tu@email.com"
#
# Solo se necesita ejecutar una vez. Verifica en:
#   https://us-east-1.console.aws.amazon.com/billing/home#/budgets

param(
  [Parameter(Mandatory)]
  [string]$Email
)

$ACCOUNT_ID = "943939515117"
$PROFILE    = "SandaHack"
$BUDGET_NAME = "IntrsuoZeroSpend"

Write-Host ""
Write-Host "Creando alerta Zero-Spend para la cuenta $ACCOUNT_ID..." -ForegroundColor Cyan
Write-Host "Las notificaciones llegarán a: $Email" -ForegroundColor Cyan
Write-Host ""

# Presupuesto: límite de $0.01 (el mínimo que acepta Budgets para "zero spend")
$budget = @{
  BudgetName = $BUDGET_NAME
  BudgetLimit = @{
    Amount   = "0.01"
    Unit     = "USD"
  }
  TimeUnit    = "MONTHLY"
  BudgetType  = "COST"
  CostTypes   = @{
    IncludeTax              = $true
    IncludeSubscription     = $true
    UseBlended              = $false
    IncludeRefund           = $false
    IncludeCredit           = $false
    IncludeUpfront          = $true
    IncludeRecurring        = $true
    IncludeOtherSubscription= $true
    IncludeSupport          = $true
    IncludeDiscount         = $true
    UseAmortized            = $false
  }
} | ConvertTo-Json -Depth 10

# Notificación: alerta cuando el gasto REAL supere el 100% del límite ($0.01)
# y también cuando el gasto PREVISTO supere el 80%.
$notifications = @(
  @{
    Notification = @{
      NotificationType          = "ACTUAL"
      ComparisonOperator        = "GREATER_THAN"
      Threshold                 = 100
      ThresholdType             = "PERCENTAGE"
      NotificationState         = "ALARM"
    }
    Subscribers = @(
      @{ SubscriptionType = "EMAIL"; Address = $Email }
    )
  },
  @{
    Notification = @{
      NotificationType          = "FORECASTED"
      ComparisonOperator        = "GREATER_THAN"
      Threshold                 = 80
      ThresholdType             = "PERCENTAGE"
    }
    Subscribers = @(
      @{ SubscriptionType = "EMAIL"; Address = $Email }
    )
  }
) | ConvertTo-Json -Depth 10

# Guardar JSONs en archivos temporales (evita problemas con comillas en PowerShell)
$budgetFile = [System.IO.Path]::GetTempFileName() + ".json"
$notifFile  = [System.IO.Path]::GetTempFileName() + ".json"
$budget        | Out-File -FilePath $budgetFile -Encoding utf8
$notifications | Out-File -FilePath $notifFile  -Encoding utf8

$result = aws budgets create-budget `
  --account-id $ACCOUNT_ID `
  --budget    file://$budgetFile `
  --notifications-with-subscribers file://$notifFile `
  --profile $PROFILE 2>&1

Remove-Item $budgetFile, $notifFile -ErrorAction SilentlyContinue

if ($LASTEXITCODE -eq 0) {
  Write-Host ""
  Write-Host "Alerta creada correctamente." -ForegroundColor Green
  Write-Host ""
  Write-Host "Recibirás un email en $Email cuando:" -ForegroundColor White
  Write-Host "  • El gasto REAL supere $0.01 USD en el mes" -ForegroundColor Yellow
  Write-Host "  • El gasto PREVISTO vaya a superar $0.01 USD" -ForegroundColor Yellow
  Write-Host ""
  Write-Host "Verifica en la consola:" -ForegroundColor White
  Write-Host "  https://us-east-1.console.aws.amazon.com/billing/home#/budgets" -ForegroundColor Cyan
} else {
  Write-Host ""
  Write-Host "Error al crear la alerta:" -ForegroundColor Red
  Write-Host $result -ForegroundColor Red
  Write-Host ""
  Write-Host "Causas comunes:" -ForegroundColor Yellow
  Write-Host "  - El email ya está registrado en otro budget con el mismo nombre." -ForegroundColor Yellow
  Write-Host "  - La cuenta no tiene permisos de Billing (pídelos en la consola raíz)." -ForegroundColor Yellow
}
