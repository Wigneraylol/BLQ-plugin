import * as vscode from 'vscode';
import { exec } from 'child_process';

function snakeToPascal(text: string): string {
    return text.split('_').map(word => word[0].toUpperCase() + word.slice(1).toLowerCase()).join('');
}

function pascalToSnake(text: string): string {
    return text.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
}

// ------ Определить тип переменной ------

function detectCase(text: string): 'snake' | 'pascal' | 'unknown' {
    if (text.includes('_') && text === text.toLowerCase()) return 'snake';
    if (/^[A-Z]/.test(text) && !text.includes('_')) return 'pascal';
    return 'unknown';
}

// ----- Найти и пеерименовать в тексте ------

function renameInFile(document: vscode.TextDocument, variableName: string, targetCase: 'snake' | 'pascal') {
    const newName = targetCase === 'pascal' ? snakeToPascal(variableName) : pascalToSnake(variableName);
    const ranges: vscode.Range[] = [];
    const escaped = variableName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'g');
    const text = document.getText();
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
        const start = document.positionAt(match.index);
        const end = document.positionAt(match.index + match[0].length);
        ranges.push(new vscode.Range(start, end));
    }

    return { ranges, newName };
}

// ----- git add ------

function GitAddCurrentFile() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return vscode.window.showErrorMessage('Нет активного редактора');

    const filePath = editor.document.uri.fsPath;
    const workspace = vscode.workspace.getWorkspaceFolder(editor.document.uri);
    if (!workspace) return vscode.window.showErrorMessage('Файл не в рабочей области');

    exec(`git add "${filePath}"`, { cwd: workspace.uri.fsPath }, (error) => {
        error ? vscode.window.showErrorMessage(`Ошибка git add: ${error.message}`)
              : vscode.window.showInformationMessage(`Файл добавлен и готов к коммиту: ${filePath}`);
    });
}

// ----- Удаление слешей/решеток ------

function RemoveSlashes() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return vscode.window.showWarningMessage('Текстовый редактор не найден!');

    const document = editor.document;
    const selections = editor.selections;

    editor.edit(editBuilder => {
        selections.forEach(selection => {
            const text = selection.isEmpty ? document.lineAt(selection.active.line).text : document.getText(selection);
            const cleaned = text.replace(/[\/#]/g, '');
            if (text !== cleaned) {
                const range = selection.isEmpty 
                    ? new vscode.Range(selection.active.line, 0, selection.active.line, text.length)
                    : selection;
                editBuilder.replace(range, cleaned);
            }
        });
    }).then(success => {
        success ? vscode.window.setStatusBarMessage('Комментирующие слэши/решетки были убраны', 3000)
                : vscode.window.showErrorMessage('Ошибка при удалении комментирования');
    });
}

// ----- Переименование переменной ------

function RenameVariable() {
    const editor = vscode.window.activeTextEditor;
    if (!editor) return vscode.window.showWarningMessage('Текстовый редактор не найден');

    const document = editor.document;
    const wordRange = editor.selection.isEmpty 
        ? document.getWordRangeAtPosition(editor.selection.active) 
        : editor.selection;
    
    if (!wordRange) return vscode.window.showWarningMessage('Переменная не выбрана');

    const variableName = document.getText(wordRange);
    const currentCase = detectCase(variableName);
    if (currentCase === 'unknown') return vscode.window.showWarningMessage('Не получается определить тип переменной');

    const targetCase: 'snake' | 'pascal' = currentCase === 'snake' ? 'pascal' : 'snake';
    const newName = targetCase === 'pascal' ? snakeToPascal(variableName) : pascalToSnake(variableName);

    vscode.window.showInformationMessage(`Переименовать "${variableName}" → "${newName}"?`, 'Да', 'Нет')
        .then(choice => {
            if (choice !== 'Да') return;
            
            const result = renameInFile(document, variableName, targetCase);
            if (result.ranges.length === 0) return vscode.window.showInformationMessage('Переменная не найдена');

            editor.edit(editBuilder => {
                result.ranges.forEach(range => editBuilder.replace(range, result.newName));
            }).then(success => {
                success ? vscode.window.showInformationMessage(`Переименование "${variableName}" → "${result.newName}" произошло в ${result.ranges.length} местах`)
                        : vscode.window.showErrorMessage('Ошибка переименования');
            });
        });
}

// ----- Установить время на панели ------

function setupStatusBar() {
    const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    statusBarItem.show();

    // ----- Обновление времени ------
    function updateTime() {
        const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        statusBarItem.text = `$(clock) ${time}`;
    }
    
    updateTime();
    setInterval(updateTime, 1000);
    return statusBarItem;
}

// ----- Зарегистрировать все команды ------

function registerCommands(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        vscode.commands.registerCommand('BLQplugin.removeSlashes', RemoveSlashes),
        vscode.commands.registerCommand('BLQplugin.renameVariableCase', RenameVariable),
        vscode.commands.registerCommand('BLQplugin.gitAddCurrentFile', GitAddCurrentFile)
    );
}

// ------ Исполняется при активации плагина ------

 export function activate(context: vscode.ExtensionContext) {
     const statusBarItem = setupStatusBar();
     registerCommands(context);
     context.subscriptions.push(statusBarItem);
 }

 export function deactivate() {}