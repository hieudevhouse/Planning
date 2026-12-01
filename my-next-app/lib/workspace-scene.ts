const workspaceScenes = [
  { file: 'sunday', name: 'Vườn hoa anh đào', accent: '#f5b8d9', surface: '#34243b' },
  { file: 'monday', name: 'Rừng núi đầu tuần', accent: '#a1edb0', surface: '#19362a' },
  { file: 'tuesday', name: 'Góc đọc sách bên rừng', accent: '#ffcf91', surface: '#3d2c24' },
  { file: 'wednesday', name: 'Hồ xanh giữa núi', accent: '#a8ceff', surface: '#233451' },
  { file: 'thursday', name: 'Đồng hoa oải hương', accent: '#d6bfff', surface: '#312747' },
  { file: 'friday', name: 'Bờ biển lúc hoàng hôn', accent: '#ffb5a6', surface: '#422b31' },
  { file: 'saturday', name: 'Thác nước trong rừng', accent: '#8be6e1', surface: '#1a383c' },
];

export function getWorkspaceScene(date: string) {
  const dayOfWeek = new Date(date + 'T00:00:00Z').getUTCDay();
  return workspaceScenes[dayOfWeek];
}
