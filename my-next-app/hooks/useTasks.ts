// hooks/useTasks.ts
import { useState, useEffect } from 'react';
import { Task, Tasks } from '../lib/types';
import { getApiErrorMessage, taskApi, type ApiTask } from '../lib/api';
import { toast } from 'react-hot-toast';

// Helper: Convert API task to frontend format
const convertApiTask = (apiTask: ApiTask): Task & { _id: string } => ({
  _id: apiTask._id,
  name: apiTask.name,
  start: apiTask.start,
  duration: apiTask.duration,
  priority: apiTask.priority,
  note: apiTask.note || '',
  group: apiTask.group,
  completed: apiTask.completed,
});

export const useTasks = (enabled: boolean, year: number, month: number) => {
  const [tasks, setTasks] = useState<Tasks>({});
  const [resolved, setResolved] = useState<{ key: string; error?: string } | null>(null);
  const [reload, setReload] = useState(0);
  const key = `${year}-${month}-${reload}`;

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    taskApi.getByMonth(year, month, signal).then(data => {
      if (signal.aborted) return;
      setTasks(Object.fromEntries(Object.entries(data).map(([date, items]) => [date, items.map(convertApiTask)])));
      setResolved({ key });
    }).catch(error => {
      if (signal.aborted) return;
      setResolved({ key, error: getApiErrorMessage(error, 'Không thể tải công việc.') });
    });
    return () => controller.abort();
  }, [enabled, year, month, key]);

  // Add task
  const addTask = async (dateKey: string, task: Omit<Task, '_id'>) => {
    try {
      const newTask = await taskApi.create({
        name: task.name,
        date: dateKey,
        start: task.start,
        duration: task.duration,
        priority: task.priority,
        note: task.note,
        group: task.group,
      });

      // Update local state
      setTasks((prev) => ({
        ...prev,
        [dateKey]: [...(prev[dateKey] || []), convertApiTask(newTask)],
      }));

      toast.success('Đã thêm công việc.');
      return newTask;
    } catch (error) {
      throw error;
    }
  };

  // Update task
  const updateTask = async (
    dateKey: string,
    index: number,
    updates: Partial<Task> & { date?: string }
  ) => {
    try {
      const taskToUpdate = tasks[dateKey][index] as Task & { _id: string };
      const updatedTask = await taskApi.update(taskToUpdate._id, updates);

      // Update local state
      setTasks((prev) => {
        const newTasks = { ...prev };
        const oldDateTasks = [...(newTasks[dateKey] || [])];
        
        // Nếu đổi ngày, cần di chuyển task
        if (updates.date && updates.date !== dateKey) {
          // Xóa khỏi ngày cũ
          oldDateTasks.splice(index, 1);
          if (oldDateTasks.length === 0) {
            delete newTasks[dateKey];
          } else {
            newTasks[dateKey] = oldDateTasks;
          }
          
          // Thêm vào ngày mới
          newTasks[updates.date] = [
            ...(newTasks[updates.date] || []),
            convertApiTask(updatedTask),
          ];
        } else {
          // Cập nhật tại chỗ
          oldDateTasks[index] = convertApiTask(updatedTask);
          newTasks[dateKey] = oldDateTasks;
        }
        
        return newTasks;
      });

      toast.success('Đã cập nhật công việc.');
      return updatedTask;
    } catch (error) {
      throw error;
    }
  };

  // Delete task
  const deleteTask = async (dateKey: string, index: number) => {
    try {
      const taskToDelete = tasks[dateKey][index] as Task & { _id: string };
      await taskApi.delete(taskToDelete._id);

      // Update local state
      setTasks((prev) => {
        const newTasks = { ...prev };
        const dateTasks = [...newTasks[dateKey]];
        dateTasks.splice(index, 1);
        
        if (dateTasks.length === 0) {
          delete newTasks[dateKey];
        } else {
          newTasks[dateKey] = dateTasks;
        }
        
        return newTasks;
      });

      toast.success('Đã xóa công việc.');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Không thể xóa công việc'));
      throw error;
    }
  };

  // Toggle complete
  const toggleComplete = async (dateKey: string, index: number) => {
    try {
      const taskToToggle = tasks[dateKey][index] as Task & { _id: string };
      const updatedTask = await taskApi.toggleComplete(taskToToggle._id);

      // Update local state
      setTasks((prev) => ({
        ...prev,
        [dateKey]: prev[dateKey].map((t, i) =>
          i === index ? convertApiTask(updatedTask) : t
        ),
      }));

      return updatedTask;
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Không thể cập nhật trạng thái'));
      throw error;
    }
  };

  return {
    tasks: resolved?.key === key && !resolved.error ? tasks : {},
    loading: resolved?.key !== key,
    error: resolved?.key === key ? resolved.error : undefined,
    addTask,
    updateTask,
    deleteTask,
    toggleComplete,
    refresh: () => setReload(reload => reload + 1),
  };
};
