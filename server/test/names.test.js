// Nombres en la sala (apodo o «Bot 1») y los 3 comandos posibles de las tareas de terminal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { uniqueNickname, nextBotName } from '../game/rooms.js';
import { TASKS, taskSolved } from '../game/tasks.js';

test('nombres: los bots van numerados y nadie repite nombre ni imita al sistema', () => {
  const players = [{ nickname: 'Ana' }, { nickname: 'Bot 1' }];
  assert.equal(nextBotName([]), 'Bot 1');
  assert.equal(nextBotName(players), 'Bot 2');
  assert.equal(nextBotName([{ nickname: 'Bot 2' }]), 'Bot 1'); // reutiliza el número libre
  assert.equal(uniqueNickname('Beto', players), 'Beto');
  assert.equal(uniqueNickname('ana', players), 'ana 2');
  assert.equal(uniqueNickname('bot 1', players), 'bot 1 2');
  assert.equal(uniqueNickname('???', players), 'Robot');
  assert.equal(uniqueNickname('INTERNET', players), 'Robot');
});

test('terminal: se sugieren 3 comandos y solo uno resuelve la tarea', () => {
  for (const id of ['T_DISK', 'T_MINER', 'T_CRON']) {
    for (let i = 0; i < 20; i++) {
      const task = TASKS[id].make(Math.random);
      assert.equal(new Set(task.data.suggest).size, 3, id);
      assert.equal(task.data.suggest.filter((cmd) => taskSolved(task, cmd)).length, 1, id);
    }
  }
});
